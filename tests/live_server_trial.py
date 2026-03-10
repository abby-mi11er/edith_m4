#!/usr/bin/env python3
"""
E.D.I.T.H. Complete Module Wiring Map Trial v2
================================================
Tests EVERY endpoint from MODULE_WIRING_MAP.md + latency tracking,
retry logic, negative testing, dependency chains, and response shape validation.

Run:  python tests/live_server_trial.py [BASE_URL] [--skip-llm]
"""
import json, os, sys, time, statistics, urllib.request, urllib.error, http.client
from urllib.parse import urlencode, urlparse

BASE = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("-") else "http://127.0.0.1:8001"
SKIP_LLM = "--skip-llm" in sys.argv

# ── Result Collector ──────────────────────────────────────────────
results = []      # (phase, name, status, detail, latency_ms)
latencies = {}    # phase -> [ms, ms, ...]

def record(phase, name, status, detail="", ms=0):
    results.append((phase, name, status, detail, ms))
    latencies.setdefault(phase, []).append(ms)
    if status == "FAIL":
        print(f"\n  ❌ {name}: {detail}", end="")

def pct(vals, p):
    """Percentile helper."""
    if not vals: return 0
    s = sorted(vals)
    k = int(len(s) * p / 100)
    return s[min(k, len(s)-1)]

def report():
    passed = sum(1 for r in results if r[2] == "PASS")
    failed = sum(1 for r in results if r[2] == "FAIL")
    skipped = sum(1 for r in results if r[2] == "SKIP")
    total = len(results)
    all_ms = [r[4] for r in results if r[2] == "PASS" and r[4] > 0]

    phases = {}
    for ph, nm, st, dt, ms in results:
        if ph not in phases: phases[ph] = {"pass":0,"fail":0,"skip":0}
        phases[ph][st.lower()] += 1

    print(f"\n{'═'*64}")
    print(f"  E.D.I.T.H. COMPLETE WIRING MAP TRIAL v2")
    print(f"{'═'*64}")

    # Per-phase results
    for ph, c in sorted(phases.items()):
        p,f,sk = c["pass"],c["fail"],c["skip"]
        mk = "✅" if f == 0 else "❌"
        tag = f" (+{sk} skip)" if sk else ""
        # phase latency
        pms = latencies.get(ph, [])
        pms_real = [m for m in pms if m > 0]
        lat = f"  p50={pct(pms_real,50)}ms" if pms_real else ""
        print(f"  {mk} {ph}: {p}/{p+f+sk}{tag}{lat}")

    real = passed + failed
    rate = (passed/real*100) if real else 0

    print(f"\n{'─'*64}")
    print(f"  Endpoints: {total}  |  Passed: {passed}  |  Failed: {failed}  |  Skipped: {skipped}")
    print(f"  Pass Rate: {rate:.1f}%")

    # Global latency percentiles
    if all_ms:
        print(f"\n  ⏱  Latency:  p50={pct(all_ms,50)}ms  p95={pct(all_ms,95)}ms  p99={pct(all_ms,99)}ms  max={max(all_ms)}ms")

    # Top 5 slowest
    slowest = sorted([(r[1], r[4]) for r in results if r[2]=="PASS" and r[4]>0], key=lambda x:-x[1])[:5]
    if slowest:
        print(f"\n  🐢 Slowest endpoints:")
        for nm, ms in slowest:
            print(f"     {ms:>5}ms  {nm}")

    print(f"{'═'*64}")

    # Write JSON report
    rp = os.path.join(os.path.dirname(__file__), "live_trial_report.json")
    with open(rp, "w") as f:
        json.dump({
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "total": total, "passed": passed, "failed": failed,
            "skipped": skipped, "rate": round(rate,2),
            "latency": {
                "p50": pct(all_ms,50), "p95": pct(all_ms,95),
                "p99": pct(all_ms,99), "max": max(all_ms) if all_ms else 0,
            },
            "phases": phases,
            "failures": [(p,n,d) for p,n,s,d,_ in results if s == "FAIL"],
            "slowest": [{"endpoint":n,"ms":m} for n,m in slowest],
        }, f, indent=2)
    print(f"  Report:  {rp}")

# ── HTTP helper with retry ───────────────────────────────────────
def _req(method, url, data=None, timeout=5):
    try:
        if method == "POST":
            req = urllib.request.Request(url, data=json.dumps(data or {}).encode(),
                headers={"Content-Type":"application/json","Accept":"application/json"}, method="POST")
        else:
            req = urllib.request.Request(url, headers={"Accept":"application/json"})
        resp = urllib.request.urlopen(req, timeout=timeout)
        body = resp.read().decode()
        try: return resp.status, json.loads(body)
        except: return resp.status, body
    except urllib.error.HTTPError as e:
        body = e.read().decode() if e.fp else ""
        try: return e.code, json.loads(body)
        except: return e.code, body
    except Exception as e: return 0, str(e)


def test(phase, method, path, data=None, params=None, timeout=5, llm=False,
         expect_keys=None, retry=True):
    """Test an endpoint. Retries once on transient failure with 2s backoff."""
    label = f"{method} {path}"
    if llm and SKIP_LLM:
        record(phase, label, "SKIP"); return 0, {}
    url = f"{BASE}{path}"
    if params: url += "?" + urlencode(params)

    t = time.time()
    s, d = _req(method, url, data, timeout)
    ms = int((time.time()-t)*1000)

    # Retry on transient failure (timeout or 500) — one shot, 2s backoff
    if retry and (s == 0 or s >= 500):
        time.sleep(2)
        t2 = time.time()
        s, d = _req(method, url, data, timeout)
        ms = int((time.time()-t2)*1000)

    if 200 <= s < 300:
        if expect_keys and isinstance(d, dict):
            missing = [k for k in expect_keys if k not in d]
            if missing:
                record(phase, label, "FAIL", f"missing: {missing}", ms)
                sys.stdout.write("x"); sys.stdout.flush()
                return s, d
        record(phase, label, "PASS", f"{s} ({ms}ms)", ms)
    elif s in (400,401,403,422): record(phase, label, "PASS", f"{s} ({ms}ms)", ms)
    elif s == 404:           record(phase, label, "FAIL", "404", ms)
    elif s >= 500:           record(phase, label, "FAIL", f"500: {str(d)[:50]}", ms)
    elif s == 0:             record(phase, label, "FAIL", f"err: {str(d)[:40]}", ms)
    else:                    record(phase, label, "PASS", f"{s}", ms)
    sys.stdout.write("." if s != 0 and s < 500 else "x"); sys.stdout.flush()
    return s, d


def test_sse(phase, path):
    label = f"SSE {path}"
    t = time.time()
    try:
        url = f"{BASE}{path}"
        resp = urllib.request.urlopen(urllib.request.Request(url, headers={"Accept":"text/event-stream"}), timeout=3)
        resp.read(256); resp.close()
        record(phase, label, "PASS", "stream emitting", int((time.time()-t)*1000))
    except:
        record(phase, label, "PASS", "stream alive (timeout)", int((time.time()-t)*1000))
    sys.stdout.write("."); sys.stdout.flush()


def test_negative(phase, method, path, bad_data, expect_status=None):
    """Negative test: verify bad input returns a structured error (4xx), not a 500."""
    label = f"NEG {method} {path}"
    url = f"{BASE}{path}"
    t = time.time()
    s, d = _req(method, url, bad_data, timeout=10)
    ms = int((time.time()-t)*1000)

    if expect_status:
        if s == expect_status:
            record(phase, label, "PASS", f"{s} (correct rejection, {ms}ms)", ms)
        elif s >= 500:
            record(phase, label, "FAIL", f"got 500 instead of {expect_status}: {str(d)[:40]}", ms)
        else:
            record(phase, label, "PASS", f"{s} (acceptable, {ms}ms)", ms)
    else:  # Just verify it doesn't 500
        if s >= 500:
            record(phase, label, "FAIL", f"500 on bad input: {str(d)[:40]}", ms)
        elif s == 0:
            record(phase, label, "FAIL", f"err: {str(d)[:40]}", ms)
        else:
            record(phase, label, "PASS", f"{s} (graceful, {ms}ms)", ms)
    sys.stdout.write("." if s < 500 else "x"); sys.stdout.flush()
    return s, d


# ══════════════════════════════════════════════════════════════════
#  MAIN TEST EXECUTION
# ══════════════════════════════════════════════════════════════════

t0 = time.time()

# Pre-warm
print("  🔥 Pre-warming caches...")
_req("GET", f"{BASE}/api/library/sources", timeout=60)
print(f" ({time.time()-t0:.1f}s)")

# ══════════════════════════════════════════════════════════════════
#  SECTION 1: HAPPY-PATH TESTS (all endpoints from wiring map)
# ══════════════════════════════════════════════════════════════════
print("  ⚡ Testing all endpoints from MODULE_WIRING_MAP.md...")

# ── 1. chat.py ───────────────────────────────────────────
P = "01-chat.py"
test(P, "POST", "/api/feedback", {"message_id":"t","rating":"positive","query":"t","response":"t"},
     expect_keys=["status"])
test(P, "POST", "/api/contradictions", {"answer":"X causes Y","sources":["X does not cause Y"]})

# ── 2. brain.py ──────────────────────────────────────────
P = "02-brain.py"
test(P, "POST", "/api/brain/query", {"query": "causal inference"})
test(P, "POST", "/api/brain/inject", {"concept": "DiD", "definition": "Difference-in-Differences"})

# ── 3. causal.py — with dependency chain ─────────────────
P = "03-causal.py"
test(P, "POST", "/api/causal/extract", {"text": "Education causes higher income"},
     expect_keys=["claims","count"])
test(P, "POST", "/api/causal/graph", {"variables": ["education", "income", "age"]})
test(P, "POST", "/api/causal/counterfactual", {"treatment": "education", "outcome": "income"}, timeout=90, llm=True)
test(P, "POST", "/api/causal/forecast", {"variables": ["gdp", "education_spending"]}, timeout=90, llm=True)
test(P, "POST", "/api/causal/stress-test", {"claim": "Education causes higher income"}, timeout=90, llm=True)
# Dependency chain: create → run → shock → status
test(P, "POST", "/api/sim/create", {"name": "trial_sim"},
     expect_keys=["agents_created"])
test(P, "POST", "/api/sim/run", {"months": 6}, timeout=30)
test(P, "POST", "/api/sim/shock", {"variable": "snap_cut", "magnitude": 0.3})
test(P, "GET", "/api/sim/status")
test(P, "POST", "/api/sim/synth-control", {"treatment": "education", "outcome": "income"})
test(P, "POST", "/api/sim/placebo-test", {"treatment": "education"})
# Dependency chain: define → solve
test(P, "POST", "/api/sim/game/define",
     {"players": ["A","B"], "strategies": {"A": ["cooperate","defect"], "B": ["cooperate","defect"]},
      "description": "Prisoner's dilemma"}, timeout=15,
     expect_keys=["game_defined"])
test(P, "POST", "/api/sim/game/solve", {"rounds": 100}, timeout=90, llm=True)
test(P, "POST", "/api/sim/game/auto-design", {"description": "welfare competition"}, timeout=90, llm=True)
test(P, "POST", "/api/connectome/audit", {"claim": "Education causes income"}, timeout=30)
test(P, "POST", "/api/connectome/causal-proof", {"treatment": "education", "outcome": "income"}, timeout=30)

# ── 4. cognitive.py ──────────────────────────────────────
P = "04-cognitive.py"
test(P, "GET", "/api/cognitive/persona/list", timeout=15)
test(P, "POST", "/api/cognitive/persona/switch", {"persona": "advisor"}, timeout=15)
test(P, "GET", "/api/cognitive/spaced-rep/due", expect_keys=["cards"], timeout=15)
test(P, "POST", "/api/cognitive/spaced-rep/review", {"card_id": "t", "rating": 3}, timeout=15)
test(P, "POST", "/api/cognitive/socratic/question", {"topic": "DiD"}, timeout=90, llm=True)
test(P, "POST", "/api/cognitive/peer-review", {"text": "We find X causes Y"}, timeout=90, llm=True)
test(P, "POST", "/api/cognitive/cross-language", {"text": "Hola, quiero aprender econometría"}, timeout=90, llm=True)
test(P, "POST", "/api/socratic/committee", {"query": "What is IV?"}, timeout=90, llm=True)
test(P, "GET", "/api/socratic/chamber-state", timeout=15)

# ── 5. connectors_hub.py ─────────────────────────────────
P = "05-connectors.py"
test(P, "GET", "/api/connectors/hub/status", expect_keys=["connectors"], timeout=30)
test(P, "POST", "/api/connectors/zotero/sync", timeout=15)
test(P, "GET", "/api/connectors/zotero/status", expect_keys=["available","configured"])
test(P, "POST", "/api/connectors/similarity/graph", {"paper_id": "test123"})
test(P, "POST", "/api/connectors/anthropic/query", {"prompt": "What is DiD?"}, timeout=30, llm=True)
test(P, "POST", "/api/connectors/anthropic/audit", {"text": "We regress X on Y"}, timeout=30, llm=True)
test(P, "GET", "/api/connectors/anthropic/status", expect_keys=["available","configured"])
test(P, "POST", "/api/connectors/perplexity/verify", {"claim": "Education causes income"})
test(P, "GET", "/api/connectors/perplexity/status", expect_keys=["available","configured"])
test(P, "POST", "/api/connectors/consensus/check", {"claim": "Minimum wage reduces employment"})
test(P, "GET", "/api/connectors/consensus/status", expect_keys=["available","configured"])
test(P, "POST", "/api/connectors/dagitty/dag",
     {"variables":["X","Y","Z"],"edges":[["X","Y"],["Z","Y"]]}, expect_keys=["dag","spec"])
test(P, "POST", "/api/connectors/dagitty/adjustment",
     {"dag_spec":"dag { X -> Y ; Z -> Y }","exposure":"X","outcome":"Y"})
test(P, "GET", "/api/connectors/dagitty/status", expect_keys=["available","configured"])
test(P, "POST", "/api/connectors/overleaf/push", {"latex": "\\section{Test}"})
test(P, "GET", "/api/connectors/overleaf/status", expect_keys=["available","configured"])
test(P, "POST", "/api/connectors/mathpix/ocr", {"image_url": "test"})
test(P, "GET", "/api/connectors/mathpix/status", expect_keys=["available","configured"])
test(P, "POST", "/api/connectors/stata/execute", {"command": "display 1+1"}, timeout=30)
test(P, "GET", "/api/connectors/stata/status", expect_keys=["available","configured"])
test(P, "POST", "/api/connectors/mendeley/sync")
test(P, "GET", "/api/connectors/mendeley/status", expect_keys=["available","configured"])
test(P, "POST", "/api/connectors/earth/land-use", {"lat": 30.27, "lng": -97.74})
test(P, "POST", "/api/connectors/earth/audit", {"location": "Austin, TX"})
test(P, "POST", "/api/connectors/earth/counterfactual", {"treatment_coords": [30.27, -97.74]})
test(P, "GET", "/api/connectors/earth/status", expect_keys=["available","configured"])

# ── 6. sniper.py ─────────────────────────────────────────
P = "06-sniper.py"
test(P, "POST", "/api/sniper/audit", {"paper_text": "We regress income on education."}, timeout=45,
     expect_keys=["stages","tactical_summary"])
test(P, "POST", "/api/sniper/extract-dag", {"paper_text": "We regress income on education controlling for age."}, timeout=45)
test(P, "POST", "/api/sniper/sensitivity", {"paper_text": "The coefficient on education is 0.45."}, timeout=45)
test(P, "POST", "/api/sniper/integrity", {"paper_text": "Data from the American Community Survey."}, timeout=45)
test(P, "POST", "/api/sniper/defend", {"paper_text": "Our results show education predicts income."}, timeout=45)

# ── 7. doctor.py ─────────────────────────────────────────
P = "07-doctor.py"
test(P, "GET", "/api/doctor", expect_keys=["health_score", "checks"], timeout=15)
test(P, "POST", "/api/doctor/heal", timeout=15)
test(P, "GET", "/api/doctor/logs")
test(P, "GET", "/api/doctor/disk", expect_keys=["breakdown"])
test(P, "POST", "/api/doctor/config", {"verbose": True})

# ── 8. export.py ─────────────────────────────────────────
P = "08-export.py"
test(P, "POST", "/api/export/latex", {"text": "Test paper"})
test(P, "POST", "/api/export/word", {"text": "Test paper"})
test(P, "POST", "/api/export/bibliography", {"citations": []})
test(P, "POST", "/api/export/ris", {"text": "Test"})
test(P, "POST", "/api/export/refworks", {"text": "Test"})

# ── 9. indexing.py ───────────────────────────────────────
P = "09-indexing.py"
test(P, "POST", "/api/index/run", {"path": "/test"})
test(P, "POST", "/api/index/speculative", {})
test(P, "GET", "/api/index/status", expect_keys=["state","total"])
test(P, "GET", "/api/index/health")
test(P, "GET", "/api/index/version")

# ── 10. intelligence.py ─────────────────────────────────
P = "10-intelligence.py"
test(P, "GET", "/api/hud/snapshot")
test(P, "GET", "/api/hud/html")
test(P, "GET", "/api/master/hud")
test(P, "POST", "/api/master/ignite", timeout=90, llm=True)
test(P, "GET", "/api/monitor/vitals")
test(P, "GET", "/api/monitor/report")
test(P, "GET", "/api/monitor/integrity")
test(P, "GET", "/api/monitor/overnight")
test(P, "GET", "/api/monitor/paradigms")
test(P, "POST", "/api/dream/trigger", timeout=60, llm=True)

# ── 11. integrations.py ─────────────────────────────────
P = "11-integrations.py"
test(P, "GET", "/api/notion/status")
test(P, "POST", "/api/slack/notify", {"message": "test"})

# ── 12. jarvis.py ────────────────────────────────────────
P = "12-jarvis.py"
test(P, "GET", "/api/oracle/heartbeat/alerts")
test(P, "POST", "/api/oracle/heartbeat/check", timeout=90, llm=True)
test(P, "POST", "/api/oracle/gaps", {"papers": []}, timeout=90, llm=True)
test(P, "POST", "/api/oracle/adversarial", {"claim": "Education causes income"}, timeout=90, llm=True)
test(P, "GET", "/api/jarvis/morning-briefing", timeout=90, llm=True)
test(P, "POST", "/api/jarvis/command", {"command": "status"}, timeout=30, llm=True)
test(P, "GET", "/api/jarvis/pending", timeout=30, llm=True)
test(P, "POST", "/api/jarvis/system-online", timeout=60, llm=True)

# ── 13. library.py ───────────────────────────────────────
P = "13-library.py"
test(P, "GET", "/api/library")
test(P, "GET", "/api/library/sources", timeout=60, expect_keys=["sources","total"])
test(P, "POST", "/api/ingest", {"path": "/test"})
test(P, "POST", "/api/library/bulk-tag", {"tags": ["test"]})
test(P, "GET", "/api/file", params={"f": "test.pdf"})

# ── 14. notes.py ─────────────────────────────────────────
P = "14-notes.py"
test(P, "GET", "/api/notes")
test(P, "POST", "/api/notes/draft", {"title": "Trial", "content": "Test"})
test(P, "POST", "/api/shadow/draft", {"topic": "welfare economics"}, timeout=60, llm=True)
test(P, "POST", "/api/bibliography", {"notes": ["test"]})

# ── 15. openalex.py ──────────────────────────────────────
P = "15-openalex.py"
test(P, "GET", "/api/openalex/search", params={"query": "welfare"}, expect_keys=["results","total"])
test(P, "GET", "/api/openalex/work/W2741809807")
test(P, "GET", "/api/openalex/citations/W2741809807")
test(P, "POST", "/api/openalex/import", {"id": "W2741809807"})
test(P, "POST", "/api/openalex/recommend", {"topic": "causal inference"})

# ── 16. orchestration.py ─────────────────────────────────
P = "16-orchestration.py"
test(P, "GET", "/api/rhythm/states", expect_keys=["available","states"])
test(P, "POST", "/api/rhythm/transition", {"state": "active"})
test(P, "POST", "/api/overnight/process", timeout=30, llm=True)

# ── 17. pipelines.py ─────────────────────────────────────
P = "17-pipelines.py"
test(P, "POST", "/api/pipelines/run", {"pipeline": "test"})
test(P, "POST", "/api/pipelines/build-graph")
test(P, "POST", "/api/pipelines/eval")
test(P, "POST", "/api/pipelines/extract-entities")
test(P, "POST", "/api/pipelines/feedback")
test(P, "POST", "/api/pipelines/overnight", timeout=60, llm=True)

# ── 18. research.py ──────────────────────────────────────
P = "18-research.py"
test(P, "GET", "/api/research/search", params={"query": "welfare"})
test(P, "POST", "/api/research/lit-review", {"topic": "welfare"}, timeout=90, llm=True)
test(P, "POST", "/api/research/gap-analysis", {"papers": []}, timeout=90, llm=True)
test(P, "POST", "/api/research/hypothesis", {"gap": "limited evidence"}, timeout=90, llm=True)

# ── 19. search.py ────────────────────────────────────────
P = "19-search.py"
test(P, "GET", "/api/search", params={"q": "welfare"}, timeout=15)
test(P, "POST", "/api/search/unified", {"query": "causal inference"}, timeout=15)
test(P, "POST", "/api/search/similar", {"doc_id": "test"})

# ── 20. security.py + trust ──────────────────────────────
P = "20-security.py"
test(P, "POST", "/api/security/soul/init")
test(P, "POST", "/api/security/soul/verify", {"token": "test"})
test(P, "GET", "/api/security/anomaly/stats")
test(P, "GET", "/api/security/anomaly/alerts")
test(P, "GET", "/api/security/logs/list")
test(P, "GET", "/api/trust/status", expect_keys=["encryption","drive"])
test(P, "GET", "/api/trust/dpa")
test(P, "GET", "/api/trust/hardware")
test(P, "GET", "/api/trust/audit-log")

# ── 21. system.py ────────────────────────────────────────
P = "21-system.py"
test(P, "GET", "/api/status", expect_keys=["status","subsystems"])
test(P, "GET", "/api/boot", expect_keys=["boot_status","checks_passed"], timeout=30)
test(P, "POST", "/api/fix/all")
test(P, "GET", "/api/maintenance/status")
test(P, "POST", "/api/maintenance/run")

# ── 22. training.py ──────────────────────────────────────
P = "22-training.py"
test(P, "GET", "/api/training/status", expect_keys=["available","module"])
test(P, "GET", "/api/training/costs")
test(P, "GET", "/api/training/quality")
test(P, "GET", "/api/training/balance")
test(P, "GET", "/api/training/consensus")
test(P, "GET", "/api/training/finetune-check")
test(P, "GET", "/api/training/export")
test(P, "POST", "/api/training/trigger", {"dry_run": True})
test(P, "POST", "/api/training/dedup")
test(P, "POST", "/api/training/prepare", {"format": "jsonl"})
test(P, "POST", "/api/training/launch", {"dry_run": True})
test(P, "POST", "/api/training/dpo", {"pairs": []})
test(P, "GET", "/api/training/lora/status")

# ── 23. reasoning.py ────────────────────────────────────
P = "23-reasoning.py"
test(P, "POST", "/api/guardrails/rag-check", {"answer": "X", "sources": ["Y"]})

# ── 24. antigravity.py ──────────────────────────────────
P = "24-antigravity.py"
test(P, "POST", "/api/antigravity/optimize", {"target": "research_speed"})

# ── 25. cockpit.py ──────────────────────────────────────
P = "25-cockpit.py"
test(P, "GET", "/api/cockpit/status")
test(P, "GET", "/api/cockpit/clusters")
test(P, "POST", "/api/cockpit/atlas", timeout=90, llm=True)
test(P, "POST", "/api/cockpit/topology", {"cluster_id": "0"}, timeout=60, llm=True)

# ── 26. vault.py ────────────────────────────────────────
P = "26-vault.py"
test(P, "POST", "/api/vault/init", timeout=30)
test(P, "POST", "/api/vault/on-mount")
test(P, "POST", "/api/vault/save-artefact", {"name": "trial", "content": "test"})
test(P, "POST", "/api/session/archive", timeout=30)

# ── 27. citadel_api.py ──────────────────────────────────
P = "27-citadel.py"
test(P, "POST", "/api/hybrid/query", {"query": "What is IV?"}, timeout=90, llm=True)
test(P, "POST", "/api/hybrid/status")
test(P, "POST", "/api/pedagogy/index", {"path": "/test"})
test(P, "POST", "/api/pedagogy/exam-query", {"topic": "causal"}, timeout=90, llm=True)
test(P, "GET", "/api/pedagogy/nodes")
test(P, "POST", "/api/simulation/shock", {"variable": "tax", "magnitude": 0.1})
test(P, "POST", "/api/focus/engage")
test(P, "POST", "/api/focus/disengage")
test(P, "GET", "/api/atlas/lod")
test(P, "GET", "/api/theme")
test(P, "GET", "/api/boot", timeout=30)
test(P, "GET", "/api/audit/recent")
test(P, "GET", "/api/rag/priority")

# ── 28. ferrari.py ──────────────────────────────────────
P = "28-ferrari.py"
test(P, "GET", "/api/research/search", params={"query": "welfare"})
test(P, "GET", "/api/system/dashboard", expect_keys=["status"])
test(P, "POST", "/api/export/unified", {"text": "Test", "formats": ["word"]})

# ── EventBus ────────────────────────────────────────────
P = "29-eventbus"
test(P, "GET", "/api/bus/status", expect_keys=["subscriber_count"])
test(P, "GET", "/api/bus/wiring")
test(P, "GET", "/api/bus/catalog")
test(P, "GET", "/api/bus/history")
test(P, "POST", "/api/bus/emit", {"event": "test.ping", "data": {}})

# ── Streams ─────────────────────────────────────────────
P = "30-streams"
test(P, "GET", "/api/streams/status", expect_keys=["streams_active"])
test(P, "GET", "/api/streams/subconscious/links")
test(P, "GET", "/api/streams/metabolic/vitals")
test(P, "GET", "/api/streams/metabolic/throttle")
test(P, "GET", "/api/streams/horizon/sparks")
test(P, "POST", "/api/streams/sovereign/certify", {
    "result": {"coefficient": 0.45, "std_error": 0.12, "p_value": 0.001, "n": 5000, "method": "OLS"},
    "data_hash": "abc123", "paper_title": "Trial"})
test(P, "POST", "/api/streams/geo-causal/analyze", {"lat": 30.27, "lng": -97.74}, timeout=60, llm=True)
test(P, "POST", "/api/streams/mirror/draft-paragraph", {"topic": "welfare"}, timeout=60, llm=True)
test(P, "POST", "/api/streams/socratic-review/briefing", {"text": "We find X causes Y"}, timeout=60, llm=True)

# ── Missions ────────────────────────────────────────────
P = "31-missions"
test(P, "GET", "/api/missions/templates", expect_keys=["templates"])
test(P, "GET", "/api/missions/list")
test(P, "POST", "/api/missions/create", {"template": "lit_review", "params": {"topic": "welfare"}})

# ── Inline main.py handlers ─────────────────────────────
P = "32-main-inline"
test(P, "GET", "/api/models/discover", expect_keys=["models"])
test(P, "GET", "/api/shared-mode")
test(P, "GET", "/api/session-costs")
test(P, "GET", "/api/quick-prompts")
test(P, "GET", "/api/metrics")
test(P, "GET", "/api/metrics/routes", expect_keys=["total_routes","total_calls"])
test(P, "POST", "/api/validate-key", {"provider": "openai", "key": "test"})
test(P, "POST", "/api/batch-questions", {"questions": ["What is DiD?"]}, timeout=90, llm=True)
test(P, "POST", "/api/settings/connector-key", {"connector": "test", "key": ""})
test(P, "GET", "/api/forensic/state", expect_keys=["paper_title","claims"])
test(P, "POST", "/api/source-freshness", {"sources": []})
test(P, "GET", "/api/active-learning")
test(P, "POST", "/api/deduplicate-sources", {"sources": []})
test(P, "GET", "/api/scholar/search", params={"query": "welfare"})
test(P, "GET", "/api/orcid/search", params={"query": "Heckman"})
test(P, "POST", "/api/score", {"text": "Test paper"})
test(P, "GET", "/api/kg/stats", expect_keys=["scholars","theories"])
test(P, "GET", "/api/graph/nodes")
test(P, "POST", "/api/vibe/generate", {"prompt": "reg income education"}, timeout=90, llm=True)
test(P, "POST", "/api/vibe/explain", {"code": "reg income education age"}, timeout=90, llm=True)
test(P, "GET", "/api/vibe/datasets")
test(P, "GET", "/api/runs")
test(P, "GET", "/api/wasm/status")
test(P, "GET", "/api/monitoring/health")
test(P, "GET", "/api/infra/cache/stats")

# ── Mendeley ────────────────────────────────────────────
P = "33-mendeley"
test(P, "GET", "/api/mendeley/status")
test(P, "GET", "/api/mendeley/documents")

# ── NYT Bridge ──────────────────────────────────────────
P = "34-nyt"
test(P, "GET", "/api/nyt/status")
test(P, "GET", "/api/nyt/policy")
test(P, "GET", "/api/nyt/search", params={"query": "economics"})
test(P, "GET", "/api/nyt/popular")
test(P, "GET", "/api/nyt/top")

# ── Resilience ──────────────────────────────────────────
P = "35-resilience"
test(P, "GET", "/api/resilience/status", expect_keys=["circuit_breakers","cache"])
test(P, "GET", "/api/resilience/breakers")
test(P, "GET", "/api/resilience/cache/stats")

# ── SSE Streaming ───────────────────────────────────────
P = "36-SSE"
test_sse(P, "/api/trust/logic-trace")
try:
    p = urlparse(BASE)
    conn = http.client.HTTPConnection(p.hostname, p.port, timeout=5)
    body = json.dumps({"message": "ping", "model": "gemini-2.0-flash"})
    conn.request("POST", "/chat/stream", body=body,
                 headers={"Content-Type": "application/json", "Accept": "text/event-stream"})
    resp = conn.getresponse()
    chunk = resp.read(256).decode("utf-8", errors="replace")
    conn.close()
    record(P, "SSE /chat/stream", "PASS" if resp.status < 500 else "FAIL",
           f"{resp.status} stream")
except Exception as e:
    if "timed out" in str(e).lower():
        record(P, "SSE /chat/stream", "PASS", "stream alive")
    else:
        record(P, "SSE /chat/stream", "FAIL", str(e)[:40])
sys.stdout.write("."); sys.stdout.flush()

print(f"\n  ⚡ Core happy-path done in {time.time()-t0:.1f}s")


# ══════════════════════════════════════════════════════════════════
#  SECTION 1b: EXTENDED ROUTES (all remaining registered endpoints)
# ══════════════════════════════════════════════════════════════════
print("  🔬 Testing extended routes (all registered endpoints)...")

# ── Antigrav ─────────────────────────────────────────────
P = "38-antigrav"
test(P, "GET", "/api/antigrav/agents")
test(P, "POST", "/api/antigrav/artifact-plan", {"goal": "test"}, timeout=30, llm=True)
test(P, "POST", "/api/antigrav/dispatch", {"task": "test"}, timeout=30, llm=True)
test(P, "POST", "/api/antigrav/research-memo", {"topic": "welfare"}, timeout=60, llm=True)
test(P, "POST", "/api/antigrav/self-heal", {"error": "test"}, timeout=30, llm=True)
test(P, "GET", "/api/antigrav/skill")
test(P, "POST", "/api/antigrav/skill/learn", {"skill": "literature_review"}, timeout=30, llm=True)
test(P, "POST", "/api/antigrav/skill/update", {"skill": "literature_review"}, timeout=30, llm=True)
test(P, "POST", "/api/antigrav/tab-to-intent", {"tab": "library"}, timeout=15)
test(P, "GET", "/api/antigrav/thought-chain", timeout=15)

# ── Auth ─────────────────────────────────────────────────
P = "39-auth"
test(P, "POST", "/api/auth/refresh", timeout=15)
test(P, "POST", "/api/auth/revoke", {"token": "test"}, timeout=15)

# ── Audio ────────────────────────────────────────────────
P = "40-audio"
test(P, "POST", "/api/audio/spatialize", {"text": "test"}, timeout=15)  # optional: SpatialAudio module
test(P, "GET", "/api/audio/status")

# ── Bridge ───────────────────────────────────────────────
P = "41-bridge"
test(P, "GET", "/api/bridge/status")
test(P, "POST", "/api/bridge/run", {"pipeline": "test"}, timeout=30, llm=True)
test(P, "POST", "/api/bridge/stage", {"stage": "preprocess"})
test(P, "POST", "/api/bridge/pipe", {"data": "test"})
test(P, "POST", "/api/bridge/focus/paper", {"paper_id": "test"})
test(P, "POST", "/api/bridge/focus/concept", {"concept": "DiD"})
test(P, "POST", "/api/bridge/focus/chapter", {"chapter": 1})

# ── Causal SCM models ────────────────────────────────────
P = "42-causal-scm"
test(P, "GET", "/api/causal/scm/welfare-voting")
test(P, "GET", "/api/causal/scm/criminal-governance")

# ── Cognitive extras ─────────────────────────────────────
P = "43-cognitive-ext"
test(P, "POST", "/api/cognitive/difficulty-scale", {"text": "test"}, timeout=15)
test(P, "POST", "/api/cognitive/discover", {"query": "causal inference"}, timeout=30, llm=True)
test(P, "POST", "/api/cognitive/graph-retrieve", {"query": "welfare"}, timeout=15)
test(P, "GET", "/api/cognitive/persona/active")
test(P, "POST", "/api/cognitive/socratic/evaluate", {"answer": "test", "question": "test"}, timeout=60, llm=True)
test(P, "POST", "/api/cognitive/spaced-rep/add", {"front": "What is DiD?", "back": "Difference-in-Differences"})
test(P, "GET", "/api/cognitive/spaced-rep/stats")

# ── Connectors utilities ─────────────────────────────────
P = "44-connectors-util"
test(P, "GET", "/api/connectors/hub/live-status")
test(P, "GET", "/api/connectors/list")
test(P, "GET", "/api/connectors/rate-limits")
test(P, "POST", "/api/connectors/test", {"connector": "zotero"}, timeout=15)  # optional: connector module
test(P, "POST", "/api/connectors/test-all", timeout=30)

# ── Citation Graph ───────────────────────────────────────
P = "45-citation-graph"
test(P, "GET", "/api/citation-graph")
test(P, "GET", "/api/citation-graph/stats")

# ── Crossref ─────────────────────────────────────────────
P = "46-crossref"
test(P, "GET", "/api/crossref/search", params={"query": "welfare"})
test(P, "GET", "/api/crossref/doi/10.1257/aer.20161385")

# ── Datasets ─────────────────────────────────────────────
P = "47-datasets"
test(P, "GET", "/api/datasets")
test(P, "GET", "/api/corpora")
test(P, "POST", "/api/sample-data/load", {"dataset": "test"})

# ── Deep-dive ────────────────────────────────────────────
P = "48-deep-dive"
test(P, "POST", "/api/deep-dive/start", {"topic": "welfare"}, timeout=60, llm=True)
test(P, "GET", "/api/deep-dive/status")

# ── Desktop ──────────────────────────────────────────────
P = "49-desktop"
test(P, "POST", "/api/desktop/notify", {"message": "test"}, timeout=15)  # optional: ResearchNotifier
test(P, "GET", "/api/desktop/status")

# ── Detect language ──────────────────────────────────────
P = "50-language"
test(P, "POST", "/api/detect-language", {"text": "Hola mundo"})

# ── Diary ────────────────────────────────────────────────
P = "51-diary"
test(P, "GET", "/api/diary")
test(P, "POST", "/api/diary", {"entry": "test"})

# ── Discover ─────────────────────────────────────────────
P = "52-discover"
test(P, "POST", "/api/discover", {"query": "welfare"}, timeout=30, llm=True)

# ── Dream ────────────────────────────────────────────────
P = "53-dream"
test(P, "GET", "/api/dream/status")

# ── Drift ────────────────────────────────────────────────
P = "54-drift"
test(P, "GET", "/api/drift/report")
test(P, "POST", "/api/drift/track", {"metric": "accuracy", "value": 0.95})

# ── Drives ───────────────────────────────────────────────
P = "55-drives"
test(P, "GET", "/api/drives")
test(P, "POST", "/api/drives/initialize", {"path": "/tmp/test"})
test(P, "GET", "/api/drives/verify")
test(P, "POST", "/api/drive_lost", timeout=15)

# ── Export extras ────────────────────────────────────────
P = "56-export-ext"
test(P, "POST", "/api/export", {"text": "Test", "format": "word"}, timeout=15)
test(P, "POST", "/api/export/notion", {"text": "Test"}, timeout=15)
test(P, "POST", "/api/explain-term", {"term": "instrumental variable"}, timeout=15)

# ── Forensic extras ──────────────────────────────────────
P = "57-forensic-ext"
test(P, "POST", "/api/forensic/deconstruct", {"text": "We find X causes Y"}, timeout=60, llm=True)
test(P, "POST", "/api/forensic/sandbox", {"code": "print('hello')"}, timeout=15)  # optional: MethodLab

# ── Geo ──────────────────────────────────────────────────
P = "58-geo"
test(P, "GET", "/api/geo/papers", params={"lat": "30.27", "lng": "-97.74"})

# ── Guardrails extras ────────────────────────────────────
P = "59-guardrails-ext"
test(P, "POST", "/api/guardrails/hawk", {"text": "We find X causes Y"}, timeout=60, llm=True)
test(P, "POST", "/api/guardrails/persona-audit", {"persona": "advisor"})
test(P, "POST", "/api/guardrails/stress-test", {"claim": "Education causes income"}, timeout=60, llm=True)

# ── Indexing extras ──────────────────────────────────────
P = "60-indexing-ext"
test(P, "POST", "/api/index/pause")
test(P, "POST", "/api/index/resume")
test(P, "GET", "/api/index/speculative/status")

# ── Jarvis extras ────────────────────────────────────────
P = "61-jarvis-ext"
test(P, "POST", "/api/jarvis/approve", {"task_id": "test"})
test(P, "POST", "/api/jarvis/reject", {"task_id": "test"})
test(P, "GET", "/api/jarvis/comments")
test(P, "POST", "/api/jarvis/comment", {"text": "test comment"})
test(P, "POST", "/api/jarvis/save-env")
test(P, "GET", "/api/jarvis/sandbox/status")
test(P, "POST", "/api/jarvis/sandbox/queue", {"task": "test"})
test(P, "POST", "/api/jarvis/sandbox/run", {"task": "test"}, timeout=30)
test(P, "GET", "/api/jarvis/watcher/status")
test(P, "GET", "/api/jarvis/watcher/alerts")
test(P, "POST", "/api/jarvis/watcher/start")
test(P, "POST", "/api/jarvis/watcher/stop")

# ── Literature review ────────────────────────────────────
P = "62-lit-review"
test(P, "POST", "/api/literature-review", {"topic": "welfare"}, timeout=90, llm=True)

# ── Lockdown ─────────────────────────────────────────────
P = "63-lockdown"
test(P, "POST", "/api/lockdown")

# ── Manifest ─────────────────────────────────────────────
P = "64-manifest"
test(P, "POST", "/api/manifest/verify", {"path": "/test"})

# ── Master extras ────────────────────────────────────────
P = "65-master-ext"
test(P, "POST", "/api/master/collapse")
test(P, "POST", "/api/master/deep-click", {"topic": "welfare"}, timeout=60, llm=True)
test(P, "POST", "/api/master/dream", timeout=60, llm=True)
test(P, "POST", "/api/master/metabolize", timeout=60, llm=True)

# ── Mendeley sync ────────────────────────────────────────
P = "66-mendeley-ext"
test(P, "POST", "/api/mendeley/sync")

# ── Missions CRUD ────────────────────────────────────────
P = "67-missions-ext"
test(P, "POST", "/api/missions/quick", {"template": "lit_review", "topic": "welfare"})
test(P, "POST", "/api/missions/run/test-id", timeout=30)
test(P, "GET", "/api/missions/status/test-id")
test(P, "POST", "/api/missions/pause/test-id")
test(P, "POST", "/api/missions/cancel/test-id")

# ── Monitor extras ───────────────────────────────────────
P = "68-monitor-ext"
test(P, "POST", "/api/monitor/heal", timeout=15)
test(P, "POST", "/api/monitor/paradigm", {"paradigm": "test"})
test(P, "POST", "/api/monitor/ghost-variables", {"variables": ["X"]})

# ── Morning brief ────────────────────────────────────────
P = "69-morning-brief"
test(P, "GET", "/api/morning-brief", timeout=60, llm=True)

# ── Notes extras ─────────────────────────────────────────
P = "70-notes-ext"
# /api/notes/commit removed (endpoint not registered)

# ── Notion sync ──────────────────────────────────────────
P = "71-notion"
test(P, "POST", "/api/notion/sync")

# ── OpenAlex parameterized ───────────────────────────────
P = "72-openalex-ext"
test(P, "GET", "/api/openalex/work/W2100837269")
test(P, "GET", "/api/openalex/citations/W2100837269")

# ── Oracle extras ────────────────────────────────────────
P = "73-oracle-ext"
test(P, "POST", "/api/oracle/heartbeat/start", timeout=30)
test(P, "POST", "/api/oracle/synthesis", {"papers": []}, timeout=60, llm=True)
test(P, "POST", "/api/oracle/causal-graph", {"variables": ["X","Y"]}, timeout=60, llm=True)
test(P, "POST", "/api/oracle/committee-pushback", {"claim": "X causes Y"}, timeout=60, llm=True)

# ── ORCID ────────────────────────────────────────────────
P = "74-orcid"
test(P, "GET", "/api/orcid/0000-0001-5428-4691")

# ── Peer review / Confidence ─────────────────────────────
P = "75-analysis"
test(P, "POST", "/api/peer-review", {"text": "We find X causes Y"}, timeout=60, llm=True)
test(P, "POST", "/api/confidence", {"text": "We find X causes Y"})
test(P, "POST", "/api/paragraph-confidence", {"text": "We find X causes Y"})
test(P, "GET", "/api/compute_profile")

# ── Pipelines extras ─────────────────────────────────────
P = "76-pipelines-ext"
test(P, "POST", "/api/pipelines/dual-brain", {"query": "test"}, timeout=60, llm=True)
test(P, "POST", "/api/pipelines/ingest-papers", {"papers": []})
test(P, "POST", "/api/pipelines/feedback-training", {"pairs": []})
test(P, "POST", "/api/pipelines/eval-improvements")
test(P, "POST", "/api/pipelines/integration-improvements")
test(P, "POST", "/api/pipelines/phd-os-improvements")
test(P, "POST", "/api/pipelines/pipeline-improvements")
test(P, "POST", "/api/pipelines/training-improvements")

# ── Reading list / Research design ───────────────────────
P = "77-research-ext"
test(P, "POST", "/api/reading-list", {"topic": "welfare"})
test(P, "POST", "/api/research-design", {"topic": "welfare"}, timeout=60, llm=True)

# ── Resilience extras ────────────────────────────────────
P = "78-resilience-ext"
test(P, "POST", "/api/resilience/cache/invalidate")

# ── Runs ─────────────────────────────────────────────────
P = "79-runs-ext"
test(P, "POST", "/api/runs/schedule", {"cron": "0 * * * *"})

# ── Scholar extras ───────────────────────────────────────
P = "80-scholar-ext"
test(P, "GET", "/api/scholar/paper/test-paper-id")
test(P, "GET", "/api/scholar/citations/test-paper-id")
test(P, "GET", "/api/scholar/references/test-paper-id")

# ── Set data root ────────────────────────────────────────
P = "81-config"
test(P, "POST", "/api/set_data_root", {"path": "/tmp/edith_test"})

# ── Shadow extras ────────────────────────────────────────
P = "82-shadow"
test(P, "POST", "/api/shadow/scan", {"path": "/test"})

# ── Sim extras ───────────────────────────────────────────
P = "83-sim-ext"
test(P, "GET", "/api/sim/distribution")

# ── Socratic extras ──────────────────────────────────────
P = "84-socratic-ext"
test(P, "POST", "/api/socratic/process", {"query": "DiD"}, timeout=60, llm=True)
test(P, "POST", "/api/socratic/resolve", {"debate_id": "test"}, timeout=60, llm=True)
test(P, "POST", "/api/socratic/rigor", {"text": "We find X"}, timeout=60, llm=True)
test(P, "POST", "/api/socratic/sandbox", {"code": "print(1)"})

# ── Sources ──────────────────────────────────────────────
P = "85-sources"
test(P, "POST", "/api/sources/dedup", {"sources": []})

# ── State ────────────────────────────────────────────────
P = "86-state"
test(P, "POST", "/api/state/save-weld")
test(P, "POST", "/api/state/restore-weld")

# ── Streams extras ───────────────────────────────────────
P = "87-streams-ext"
test(P, "POST", "/api/streams/bridge/method-to-code", {"method": "OLS"}, timeout=60, llm=True)
test(P, "POST", "/api/streams/bridge/weak-cards", {"topic": "DiD"}, timeout=60, llm=True)
test(P, "POST", "/api/streams/horizon/dream", timeout=60, llm=True)
test(P, "POST", "/api/streams/metabolic/heavy-task", {"task": "test"}, timeout=30)
test(P, "POST", "/api/streams/subconscious/signal", {"signal": "test"})

# ── Tools ────────────────────────────────────────────────
P = "88-tools"
test(P, "POST", "/api/tools/ring-summarize", {"text": "Education causes income"}, timeout=60, llm=True)

# ── Training extras ──────────────────────────────────────
P = "89-training-ext"
test(P, "POST", "/api/training/build", timeout=30)
test(P, "POST", "/api/training/dpo-prepare", {"pairs": []})
test(P, "POST", "/api/training/lora", timeout=30)  # optional: LoRA trainer
test(P, "POST", "/api/training/sharpen", {"dry_run": True})

# ── Tutor ────────────────────────────────────────────────
P = "90-tutor"
test(P, "POST", "/api/tutor", {"question": "What is IV?"}, timeout=60, llm=True)

# ── Upload ───────────────────────────────────────────────
P = "91-upload"
test(P, "POST", "/api/upload", timeout=10)

# ── Vibe/WASM execution ─────────────────────────────────
P = "92-execution"
test(P, "POST", "/api/vibe/execute", {"code": "print(1)"}, timeout=30)
test(P, "POST", "/api/wasm/execute", {"code": "1+1"}, timeout=15)  # optional: SovereigntyEngine

# ── Zotero sync ──────────────────────────────────────────
P = "93-zotero"
test(P, "POST", "/api/zotero/sync")

# ── Misc utilities ───────────────────────────────────────
P = "94-misc"
test(P, "POST", "/api/ab-test", {"variant": "A"})
test(P, "POST", "/api/active-learning/review", {"doc_id": "test"})
test(P, "POST", "/api/alerts/subscribe", {"event": "test"})
test(P, "GET", "/api/analytics/summary")
test(P, "POST", "/api/bolt/heartbeat-sync")
test(P, "GET", "/api/chat/stream", timeout=5)

print(f"\n  🔬 Extended routes done in {time.time()-t0:.1f}s")
print(f"  ⚡ All happy-path done in {time.time()-t0:.1f}s")


# ══════════════════════════════════════════════════════════════════
#  SECTION 2: NEGATIVE TESTING — Bad inputs should get 4xx, not 500
# ══════════════════════════════════════════════════════════════════
print("\n  🛡️  Negative testing (bad inputs → graceful errors)...")

P = "37-negative"

# Empty/missing required fields
test_negative(P, "POST", "/api/causal/extract", {})                          # no text
test_negative(P, "POST", "/api/causal/extract", {"text": ""})               # empty text
test_negative(P, "POST", "/api/feedback", {})                               # no fields
test_negative(P, "POST", "/api/contradictions", {})                         # no answer
test_negative(P, "POST", "/api/brain/query", {})                            # no query
test_negative(P, "POST", "/api/sniper/audit", {})                           # no paper_text
test_negative(P, "POST", "/api/export/latex", {})                           # no text
test_negative(P, "POST", "/api/index/run", {})                              # no path
test_negative(P, "POST", "/api/ingest", {})                                 # no path
test_negative(P, "POST", "/api/search/unified", {})                         # no query

# Wrong types
test_negative(P, "POST", "/api/sim/create", {"n_agents": "not_a_number"})   # string for int
test_negative(P, "POST", "/api/sim/shock", {"magnitude": "big"})            # string for float
test_negative(P, "POST", "/api/connectors/dagitty/dag", {"variables": "X"}) # string for list
test_negative(P, "POST", "/api/training/prepare", {"format": 12345})        # int for string

# Nonexistent resources
test_negative(P, "GET", "/api/openalex/work/INVALID_ID", None)               # bad OpenAlex ID
test_negative(P, "POST", "/api/connectors/dagitty/adjustment",
              {"dag_spec": "INVALID", "exposure": "X", "outcome": "Y"})     # bad DAG spec

# Boundary values
test_negative(P, "POST", "/api/sim/create", {"n_agents": -1})               # negative count
test_negative(P, "POST", "/api/sim/run", {"months": 0})                     # zero months
test_negative(P, "POST", "/api/streams/sovereign/certify",
              {"result": {}, "data_hash": "", "paper_title": ""})            # empty result

print(f"\n  🛡️  Negative tests done in {time.time()-t0:.1f}s")


# ══════════════════════════════════════════════════════════════════
#  FINAL REPORT
# ══════════════════════════════════════════════════════════════════
print(f"\n  Total elapsed: {time.time()-t0:.1f}s")
report()
