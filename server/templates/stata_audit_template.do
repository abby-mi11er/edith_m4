* ══════════════════════════════════════════════════════════════════
* E.D.I.T.H. Methodological Sniper — Master Audit Template
* ══════════════════════════════════════════════════════════════════
* This .do file is the master sensitivity script Winnie auto-runs
* when you drag a paper into the Forensic Workbench.
*
* Usage: do stata_audit_template.do "dataset.dta" "treatment" "outcome" "control1 control2"
* Or let Winnie fill in the variables automatically.
* ══════════════════════════════════════════════════════════════════

clear all
set more off
set seed 42
timer clear
timer on 1

* ── Configuration ────────────────────────────────────────────────
* These locals are filled by Winnie or passed as arguments
local dataset    "`1'"
local treatment  "`2'"
local outcome    "`3'"
local controls   "`4'"
local strategy   "`5'"
if "`strategy'" == "" local strategy "regress"

display _newline(2)
display "╔══════════════════════════════════════════════════════════╗"
display "║  E.D.I.T.H. METHODOLOGICAL SNIPER — SENSITIVITY AUDIT  ║"
display "╚══════════════════════════════════════════════════════════╝"
display _newline

* ── §1: Load Data ────────────────────────────────────────────────
if "`dataset'" != "" {
    use "`dataset'", clear
    display "Dataset loaded: `dataset'"
    describe, short
}
else {
    display "WARNING: No dataset specified — using data in memory"
}

local N = _N
display "Observations: `N'"

* ── §2: Descriptive Statistics ───────────────────────────────────
display _newline(2)
display "══════════════════════════════════════════════════════════"
display "§2: DESCRIPTIVE STATISTICS"
display "══════════════════════════════════════════════════════════"

summarize `outcome' `treatment' `controls'
correlate `outcome' `treatment' `controls'

* ── §3: Original Model (Author's Specification) ─────────────────
display _newline(2)
display "══════════════════════════════════════════════════════════"
display "§3: ORIGINAL MODEL — Author's Specification"
display "══════════════════════════════════════════════════════════"

`strategy' `outcome' `treatment' `controls', robust
estimates store original
scalar b_orig = _b[`treatment']
scalar se_orig = _se[`treatment']
scalar p_orig = 2 * ttail(e(df_r), abs(b_orig / se_orig))

display _newline
display "Original treatment effect: β = " b_orig
display "Standard error:            SE = " se_orig
display "P-value:                   p  = " p_orig
display "Significant at 0.05?       " cond(p_orig < 0.05, "YES ✓", "NO ✗")

* ── §4: Oster Sensitivity Test (Proportional Selection) ──────────
display _newline(2)
display "══════════════════════════════════════════════════════════"
display "§4: OSTER SENSITIVITY TEST"
display "══════════════════════════════════════════════════════════"

* Restricted model (no controls)
quietly `strategy' `outcome' `treatment', robust
scalar b_restricted = _b[`treatment']

* Full model (with controls)
quietly `strategy' `outcome' `treatment' `controls', robust
scalar b_full = _b[`treatment']

* Delta = b_full / (b_restricted - b_full)
* If |δ| < 1.0, unobservables as important as observables can kill result
if abs(b_restricted - b_full) > 0.0001 {
    scalar delta = b_full / (b_restricted - b_full)
    display "Restricted β (no controls): " b_restricted
    display "Full β (with controls):     " b_full
    display "Oster δ (proportional selection): " delta
    display "|δ| = " abs(delta)
    display _newline
    if abs(delta) < 1.0 {
        display "⚠ VERDICT: FRAGILE — |δ| < 1.0 means plausible confounders can eliminate effect"
    }
    else {
        display "✓ VERDICT: ROBUST — effect survives proportional selection test"
    }
}
else {
    display "NOTE: Controls don't change the estimate — Oster test not informative"
    scalar delta = .
}

* Try psacalc if installed (Oster's formal package)
capture which psacalc
if _rc == 0 {
    display _newline "Running formal Oster (2019) bounds via psacalc..."
    capture psacalc delta `treatment', rmax(1.3)
    if _rc == 0 {
        display "Formal δ* computed. See above."
    }
}

* ── §5: Monte Carlo Fragility Test ──────────────────────────────
display _newline(2)
display "══════════════════════════════════════════════════════════"
display "§5: MONTE CARLO FRAGILITY TEST (500 perturbations)"
display "══════════════════════════════════════════════════════════"

tempname sim_results
postfile `sim_results' b_treatment se_treatment p_value using _sim_output, replace

forvalues i = 1/500 {
    preserve
    * Add ±5% Gaussian noise to treatment
    gen _noise = rnormal(0, 0.05 * abs(`treatment'))
    replace `treatment' = `treatment' + _noise
    capture quietly `strategy' `outcome' `treatment' `controls', robust
    if _rc == 0 {
        post `sim_results' (_b[`treatment']) (_se[`treatment']) ///
            (2 * ttail(e(df_r), abs(_b[`treatment'] / _se[`treatment'])))
    }
    restore
}

postclose `sim_results'
preserve
use _sim_output, clear
summarize b_treatment p_value

* Fragility Index
count if p_value > 0.05
scalar frag_pct = r(N) / _N * 100
display _newline
display "Fragility Index: " frag_pct "% of simulations lost significance"
if frag_pct > 20 {
    display "⚠ VERDICT: CRITICAL — Result is highly fragile to small data perturbations"
}
else if frag_pct > 5 {
    display "⚠ VERDICT: MARGINAL — Some fragility detected"
}
else {
    display "✓ VERDICT: ROBUST — Result withstands Monte Carlo perturbation"
}

erase _sim_output.dta
restore

* ── §6: Leave-One-Out Influence (Cook's D) ──────────────────────
display _newline(2)
display "══════════════════════════════════════════════════════════"
display "§6: INFLUENCE ANALYSIS (Cook's Distance)"
display "══════════════════════════════════════════════════════════"

quietly `strategy' `outcome' `treatment' `controls', robust
predict _cooksd, cooksd
predict _leverage, hat

summarize _cooksd _leverage
scalar max_cook = r(max)
scalar cook_threshold = 4 / `N'

display _newline
display "Max Cook's D: " max_cook
display "Threshold (4/N): " cook_threshold

count if _cooksd > cook_threshold
scalar n_influential = r(N)
display "Influential observations: " n_influential " out of " `N'

if max_cook > 0.5 {
    display "⚠ VERDICT: FAIL — Strong outlier dependency detected"
    display "The following observations are driving the result:"
    list `treatment' `outcome' _cooksd if _cooksd > cook_threshold, noobs clean
}
else if n_influential > `N' * 0.02 {
    display "⚠ VERDICT: WARNING — " n_influential " influential points (>" 2 "% of data)"
}
else {
    display "✓ VERDICT: PASS — No concerning outlier influence"
}

drop _cooksd _leverage

* ── §7: Specification Curve ─────────────────────────────────────
display _newline(2)
display "══════════════════════════════════════════════════════════"
display "§7: SPECIFICATION CURVE — Testing robustness across models"
display "══════════════════════════════════════════════════════════"

* Run the model with different subsets of controls
local n_specs = 0
local n_sig = 0

* Specification 1: No controls
quietly `strategy' `outcome' `treatment', robust
local n_specs = `n_specs' + 1
if 2 * ttail(e(df_r), abs(_b[`treatment'] / _se[`treatment'])) < 0.05 local n_sig = `n_sig' + 1
display "Spec 1 (no controls):    β=" %8.4f _b[`treatment'] " p=" %6.4f 2*ttail(e(df_r), abs(_b[`treatment']/_se[`treatment']))

* Specification 2: Full controls
quietly `strategy' `outcome' `treatment' `controls', robust
local n_specs = `n_specs' + 1
if 2 * ttail(e(df_r), abs(_b[`treatment'] / _se[`treatment'])) < 0.05 local n_sig = `n_sig' + 1
display "Spec 2 (full controls):  β=" %8.4f _b[`treatment'] " p=" %6.4f 2*ttail(e(df_r), abs(_b[`treatment']/_se[`treatment']))

* Specification 3: Logit (if not already)
if "`strategy'" != "logit" {
    capture quietly logit `outcome' `treatment' `controls', robust
    if _rc == 0 {
        local n_specs = `n_specs' + 1
        if 2 * ttail(e(df_r), abs(_b[`treatment'] / _se[`treatment'])) < 0.05 local n_sig = `n_sig' + 1
        display "Spec 3 (logit):          β=" %8.4f _b[`treatment'] " p=" %6.4f 2*ttail(e(df_r), abs(_b[`treatment']/_se[`treatment']))
    }
}

* Specification 4: Probit (if not already)
if "`strategy'" != "probit" {
    capture quietly probit `outcome' `treatment' `controls', robust
    if _rc == 0 {
        local n_specs = `n_specs' + 1
        if 2 * ttail(e(df_r), abs(_b[`treatment'] / _se[`treatment'])) < 0.05 local n_sig = `n_sig' + 1
        display "Spec 4 (probit):         β=" %8.4f _b[`treatment'] " p=" %6.4f 2*ttail(e(df_r), abs(_b[`treatment']/_se[`treatment']))
    }
}

display _newline
display "Specification curve: `n_sig' / `n_specs' specifications significant"
if `n_sig' < `n_specs' * 0.5 {
    display "⚠ VERDICT: FRAGILE — Result does not survive alternative specifications"
}
else {
    display "✓ VERDICT: ROBUST — Result holds across specifications"
}

* ── Summary ─────────────────────────────────────────────────────
timer off 1
display _newline(2)
display "╔══════════════════════════════════════════════════════════╗"
display "║  TACTICAL BRIEFING COMPLETE                             ║"
display "╚══════════════════════════════════════════════════════════╝"
display _newline
display "Elapsed time: " r(t1) " seconds"
display "Total observations: `N'"
display _newline
display "Oster δ:           " delta
display "Fragility Index:   " frag_pct "%"
display "Max Cook's D:      " max_cook
display "Spec Curve:        `n_sig'/`n_specs' significant"
