import React, { useEffect, useMemo, useRef, useState } from 'react'
import { usePanelTracker } from '../hooks/usePanelImprovements'
import { useTrackpadZoom } from '../hooks/useGestureEngine'

/* ═══════════════════════════════════════════════════════════════════
 ToolsPanel.tsx — War Room: ALL Backend Capabilities
 Every @app route in main.py + routes/*.py has a button here.
 No emojis — clean text labels matching the EDITH design system.
 ═══════════════════════════════════════════════════════════════════ */

interface TR { loading: boolean; data: any; error: string | null }
type ToolCardAction = 'none' | 'open' | 'close'

function matchesTool(query: string, fields: string[]) {
    const q = query.trim().toLowerCase()
    if (!q) return true
    return fields.join(' ').toLowerCase().includes(q)
}

function useT() {
    const [r, setR] = useState<TR>({ loading: false, data: null, error: null })
    const run = async (url: string, opts?: RequestInit) => {
        setR({ loading: true, data: null, error: null })
        try { const res = await fetch(url, opts); const d = await res.json(); setR({ loading: false, data: d, error: res.ok ? null : (d.error || `HTTP ${res.status}`) }) }
        catch (e: any) { setR({ loading: false, data: null, error: e.message }) }
    }
    return { ...r, run }
}
const J = (body: object): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

function Card({
    id,
    title,
    desc,
    keywords = [],
    query,
    action,
    actionTick,
    children,
}: {
    id: string
    title: string
    desc: string
    keywords?: readonly string[]
    query: string
    action: ToolCardAction
    actionTick: number
    children: React.ReactNode
}) {
    const [open, setOpen] = useState(false)
    const visible = matchesTool(query, [title, desc, ...keywords])

    useEffect(() => {
        if (!visible) return
        if (action === 'open') setOpen(true)
        if (action === 'close') setOpen(false)
    }, [action, actionTick, visible])

    useEffect(() => {
        if (query.trim() && visible) setOpen(true)
    }, [query, visible])

    if (!visible) return null
    return (
        <section role="region" aria-label={`${title} tool`} className="tool-card" data-tool-id={id}>
            <button type="button" className="tool-card__header" onClick={() => setOpen(!open)} aria-expanded={open}>
                <div className="tool-card__info">
                    <h3 className="tool-card__title">{title}</h3>
                    <p className="tool-card__desc">{desc}</p>
                </div>
                <span className="tool-card__chevron">{open ? '\u25BC' : '\u25B6'}</span>
            </button>
            {open && <div className="tool-card__body">{children}</div>}
        </section>
    )
}
function Res({ loading, data, error }: TR) {
    const [copied, setCopied] = useState(false)
    const json = useMemo(() => data ? JSON.stringify(data, null, 2) : '', [data])

    const copyJSON = async () => {
        if (!json) return
        try {
            await navigator.clipboard.writeText(json)
            setCopied(true)
            setTimeout(() => setCopied(false), 1200)
        } catch { /* clipboard may be unavailable */ }
    }

    if (loading) return <div className="tool-result tool-result--loading">Running...</div>
    if (error) return <div className="tool-result tool-result--error">{error}</div>
    if (data) return (
        <div className="tool-result-wrap">
            <div className="tool-result__meta">
                <span>Response</span>
                <button type="button" className="tool-result__copy-btn" onClick={copyJSON}>{copied ? 'Copied' : 'Copy JSON'}</button>
            </div>
            <pre className="tool-result tool-result--ok">{json}</pre>
        </div>
    )
    return null
}
function Inp({ v, set, ph }: { v: string; set: (s: string) => void; ph: string }) { return <input className="tool-input" placeholder={ph} value={v} onChange={e => set(e.target.value)} /> }
function Tx({ v, set, ph }: { v: string; set: (s: string) => void; ph: string }) { return <textarea className="tool-textarea" rows={3} placeholder={ph} value={v} onChange={e => set(e.target.value)} /> }
function Btn({ t, dis, fn, accent }: { t: string; dis: boolean; fn: () => void; accent?: boolean }) { return <button className={`tool-btn ${accent ? 'tool-btn--accent' : ''}`} disabled={dis} onClick={fn}>{t}</button> }
function Btn2({ t, dis, fn }: { t: string; dis: boolean; fn: () => void }) { return <button className="tool-btn tool-btn--secondary" disabled={dis} onClick={fn}>{t}</button> }

/* ── DEEP DIVE ───────────────────────────────────────────────── */
function DeepDive() { const [t, sT] = useState(''); const s = useT(); const st = useT(); return (<><div className="tool-form"><Inp v={t} set={sT} ph="Research topic..." /><div className="tool-btn-row"><Btn t="Start Deep Dive" dis={s.loading || !t.trim()} fn={() => s.run('/api/deep-dive/start', J({ topic: t.trim(), depth: 'thorough' }))} accent /><Btn2 t="Status" dis={st.loading} fn={() => st.run('/api/deep-dive/status')} /></div></div><Res {...s} />{st.data && <Res {...st} />}</>) }

/* ── PEER REVIEW ─────────────────────────────────────────────── */
function PeerReview() { const [t, sT] = useState(''); const r = useT(); return (<><div className="tool-form"><Tx v={t} set={sT} ph="Paste your writing for 6-persona critique..." /><Btn t="Run Peer Review" dis={r.loading || !t.trim()} fn={() => r.run('/api/peer-review', J({ text: t.trim() }))} /></div><Res {...r} /></>) }

/* ── SHADOW DISCOVERY ────────────────────────────────────────── */
function Shadow() { const [h, sH] = useState(''); const r = useT(); return (<><div className="tool-form"><Inp v={h} set={sH} ph="Your hypothesis or research question..." /><Btn t="Find Shadow Variables" dis={r.loading || !h.trim()} fn={() => r.run('/api/shadow/scan', J({ hypothesis: h.trim() }))} /></div><Res {...r} /></>) }

/* ── VIBE CODER ──────────────────────────────────────────────── */
function VibeCoder() { const [q, sQ] = useState(''); const d = useT(); const g = useT(); const r = useT(); const x = useT(); return (<><div className="tool-form"><Inp v={q} set={sQ} ph="What data do you want to analyze?" /><div className="tool-btn-row"><Btn t="Discover" dis={d.loading || !q.trim()} fn={() => d.run(`/api/vibe/datasets?q=${encodeURIComponent(q.trim())}`)} /><Btn t="Generate" dis={g.loading || !q.trim()} fn={() => g.run('/api/vibe/generate', J({ directive: q.trim() }))} /><Btn t="Execute" dis={r.loading || !q.trim()} fn={() => r.run('/api/vibe/execute', J({ code: q.trim() }))} accent /><Btn2 t="Explain" dis={x.loading || !q.trim()} fn={() => x.run('/api/vibe/explain', J({ code: q.trim() }))} /></div></div><Res {...d} /><Res {...g} /><Res {...r} /><Res {...x} /></>) }

/* ── SIMULATION DECK ─────────────────────────────────────────── */
function SimDeck() { const [s, sS] = useState(''); const [sh, sSh] = useState(''); const cr = useT(); const sk = useT(); const rn = useT(); const st = useT(); const di = useT(); const gd = useT(); const gs = useT(); const ga = useT(); const sc = useT(); const pl = useT(); return (<><div className="tool-form"><Inp v={s} set={sS} ph="Scenario (e.g. 'welfare reform in Lubbock County')..." /><div className="tool-btn-row"><Btn t="Create ABM" dis={cr.loading || !s.trim()} fn={() => cr.run('/api/sim/create', J({ type: 'abm', n_agents: 10000, county: 'lubbock', scenario: s.trim() }))} /><Btn2 t="Status" dis={st.loading} fn={() => st.run('/api/sim/status')} /></div></div><Res {...cr} />{cr.data?.id && <div className="tool-form"><Inp v={sh} set={sSh} ph="Shock (e.g. 'benefit_cut 20%')..." /><div className="tool-btn-row"><Btn t="Shock" dis={sk.loading || !sh.trim()} fn={() => sk.run('/api/sim/shock', J({ sim_id: cr.data.id, type: sh.trim(), magnitude: 0.2 }))} /><Btn t="Run 12 Months" dis={rn.loading} fn={() => rn.run('/api/sim/run', J({ months: 12 }))} accent /><Btn2 t="Distribution" dis={di.loading} fn={() => di.run('/api/sim/distribution?variable=anger')} /></div></div>}<Res {...sk} /><Res {...rn} /><Res {...di} /><h4 style={{ marginTop: 12 }}>Game Theory</h4><div className="tool-form"><div className="tool-btn-row"><Btn2 t="Define Game" dis={gd.loading || !s.trim()} fn={() => gd.run('/api/sim/game/define', J({ players: ['A', 'B'], strategies: {}, description: s.trim() }))} /><Btn t="Auto-Design" dis={ga.loading || !s.trim()} fn={() => ga.run('/api/sim/game/auto-design', J({ description: s.trim() }))} /><Btn2 t="Solve Nash" dis={gs.loading} fn={() => gs.run('/api/sim/game/solve', J({ rounds: 1000 }))} /></div></div><Res {...ga} /><Res {...gs} /><h4 style={{ marginTop: 12 }}>Synthetic Control</h4><div className="tool-form"><div className="tool-btn-row"><Btn t="Build Synthetic" dis={sc.loading} fn={() => sc.run('/api/sim/synth-control', J({ treated: 'lubbock', donors: [], outcome: 'voter_turnout' }))} /><Btn2 t="Placebo Test" dis={pl.loading} fn={() => pl.run('/api/sim/placebo-test', J({ treated: 'lubbock', donors: [] }))} /></div></div><Res {...sc} /><Res {...pl} /></>) }

/* ── SPACED REPETITION ───────────────────────────────────────── */
function SpacedRep() { const c = useT(); const rv = useT(); const st = useT(); const ad = useT(); const [a, sA] = useState(''); const [con, setCon] = useState(''); const [def, setDef] = useState(''); return (<><div className="tool-form"><div className="tool-btn-row"><Btn t="Due Cards" dis={c.loading} fn={() => c.run('/api/cognitive/spaced-rep/due')} /><Btn2 t="Stats" dis={st.loading} fn={() => st.run('/api/cognitive/spaced-rep/stats')} /></div></div><Res {...c} />{c.data?.cards?.[0] && <div className="tool-form"><div className="tool-card-preview"><strong>Q:</strong> {c.data.cards[0].question || c.data.cards[0].front || c.data.cards[0].concept}</div><Inp v={a} set={sA} ph="Your answer..." /><div className="tool-btn-row">{[1, 3, 5].map(q => <button key={q} className={`tool-btn ${q === 5 ? 'tool-btn--accent' : 'tool-btn--secondary'}`} disabled={rv.loading} onClick={() => rv.run('/api/cognitive/spaced-rep/review', J({ card_id: c.data.cards[0].id, quality: q }))}>{q === 1 ? 'Again' : q === 3 ? 'Hard' : 'Easy'}</button>)}</div></div>}<Res {...rv} /><Res {...st} /><h4 style={{ marginTop: 12 }}>Add Card</h4><div className="tool-form"><Inp v={con} set={setCon} ph="Concept..." /><Inp v={def} set={setDef} ph="Definition..." /><Btn t="Add Card" dis={ad.loading || !con.trim()} fn={() => ad.run('/api/cognitive/spaced-rep/add', J({ concept: con.trim(), definition: def.trim() }))} /></div><Res {...ad} /></>) }

/* ── SOCRATIC ENGINE ─────────────────────────────────────────── */
function Socratic() { const [t, sT] = useState(''); const [a, sA] = useState(''); const q = useT(); const ev = useT(); return (<><div className="tool-form"><Inp v={t} set={sT} ph="Topic to explore..." /><Btn t="Get Question" dis={q.loading || !t.trim()} fn={() => q.run('/api/cognitive/socratic/question', J({ topic: t.trim() }))} /></div><Res {...q} />{q.data && <div className="tool-form"><Inp v={a} set={sA} ph="Your answer..." /><Btn t="Evaluate" dis={ev.loading || !a.trim()} fn={() => ev.run('/api/cognitive/socratic/evaluate', J({ topic: t.trim(), answer: a.trim() }))} /></div>}<Res {...ev} /></>) }

/* ── MAINTENANCE ─────────────────────────────────────────────── */
function Maintenance() { const r = useT(); const s = useT(); return (<><div className="tool-form"><div className="tool-btn-row"><Btn t="Run Maintenance" dis={r.loading} fn={() => r.run('/api/maintenance/run', { method: 'POST' })} /><Btn2 t="Status" dis={s.loading} fn={() => s.run('/api/maintenance/status')} /></div></div><Res {...r} /><Res {...s} /></>) }

/* ── ACTIVE LEARNING ─────────────────────────────────────────── */
function ActiveLearning() { const q = useT(); const rv = useT(); return (<><div className="tool-form"><Btn t="Get Queue" dis={q.loading} fn={() => q.run('/api/active-learning')} /></div><Res {...q} />{q.data?.pending?.[0] && <div className="tool-form"><div className="tool-card-preview"><strong>Item:</strong> {q.data.pending[0].query || JSON.stringify(q.data.pending[0]).slice(0, 200)}</div><div className="tool-btn-row"><Btn t="Approve" dis={rv.loading} fn={() => rv.run('/api/active-learning/review', J({ query: q.data.pending[0].query, verdict: 'approve' }))} accent /><Btn2 t="Reject" dis={rv.loading} fn={() => rv.run('/api/active-learning/review', J({ query: q.data.pending[0].query, verdict: 'reject' }))} /></div></div>}<Res {...rv} /></>) }

/* ── CAUSAL ENGINE ───────────────────────────────────────────── */
function CausalEngine() { const [t, sT] = useState(''); const [c, sC] = useState(''); const [e, sE] = useState(''); const ex = useT(); const gr = useT(); const cf = useT(); const fc = useT(); const st = useT(); const w = useT(); const cr = useT(); return (<><div className="tool-form"><Tx v={t} set={sT} ph="Text with causal claims to extract..." /><div className="tool-btn-row"><Btn t="Extract Claims" dis={ex.loading || !t.trim()} fn={() => ex.run('/api/causal/extract', J({ text: t.trim() }))} /><Btn t="Build Graph" dis={gr.loading || !t.trim()} fn={() => gr.run('/api/causal/graph', J({ sources: [{ text: t.trim() }] }))} /></div></div><Res {...ex} /><Res {...gr} /><div className="tool-form"><Inp v={c} set={sC} ph="Cause variable..." /><Inp v={e} set={sE} ph="Effect variable..." /><div className="tool-btn-row"><Btn t="Counterfactual" dis={cf.loading || !c.trim()} fn={() => cf.run('/api/causal/counterfactual', J({ scenario: `${c.trim()} \u2192 ${e.trim()}`, n: 1000 }))} /><Btn t="Forecast" dis={fc.loading || !c.trim()} fn={() => fc.run('/api/causal/forecast', J({ policy_change: c.trim(), framework: 'submerged_state' }))} /><Btn t="Stress Test" dis={st.loading || !c.trim()} fn={() => st.run('/api/causal/stress-test', J({ cause: c.trim(), effect: e.trim() }))} /></div></div><Res {...cf} /><Res {...fc} /><Res {...st} /><div className="tool-btn-row" style={{ marginTop: 8 }}><Btn2 t="Welfare SCM" dis={w.loading} fn={() => w.run('/api/causal/scm/welfare-voting')} /><Btn2 t="Criminal SCM" dis={cr.loading} fn={() => cr.run('/api/causal/scm/criminal-governance')} /></div><Res {...w} /><Res {...cr} /></>) }

/* ── JARVIS LAYER ────────────────────────────────────────────── */
function Jarvis() { const ws = useT(); const wp = useT(); const wa = useT(); const wst = useT(); const sq = useT(); const sr = useT(); const ss = useT(); const mb = useT(); const ap = useT(); const rj = useT(); const pend = useT(); const cm = useT(); const cl = useT(); const se = useT(); const so = useT(); const [desc, setDesc] = useState(''); const [fp, setFp] = useState(''); const [cmt, setCmt] = useState(''); return (<><h4>Ambient Watcher</h4><div className="tool-form"><div className="tool-btn-row"><Btn t="Start" dis={ws.loading} fn={() => ws.run('/api/jarvis/watcher/start', { method: 'POST' })} /><Btn2 t="Stop" dis={wp.loading} fn={() => wp.run('/api/jarvis/watcher/stop', { method: 'POST' })} /><Btn2 t="Alerts" dis={wa.loading} fn={() => wa.run('/api/jarvis/watcher/alerts')} /><Btn2 t="Status" dis={wst.loading} fn={() => wst.run('/api/jarvis/watcher/status')} /></div></div><Res {...ws} /><Res {...wa} /><Res {...wst} /><h4 style={{ marginTop: 12 }}>Overnight Sandbox</h4><div className="tool-form"><Inp v={desc} set={setDesc} ph="Job description..." /><div className="tool-btn-row"><Btn t="Queue Job" dis={sq.loading || !desc.trim()} fn={() => sq.run('/api/jarvis/sandbox/queue', J({ type: 'analysis', description: desc.trim() }))} /><Btn t="Run Overnight" dis={sr.loading} fn={() => sr.run('/api/jarvis/sandbox/run', { method: 'POST' })} accent /><Btn2 t="Status" dis={ss.loading} fn={() => ss.run('/api/jarvis/sandbox/status')} /><Btn2 t="Morning Brief" dis={mb.loading} fn={() => mb.run('/api/jarvis/morning-briefing')} /></div></div><Res {...sq} /><Res {...sr} /><Res {...ss} /><Res {...mb} /><h4 style={{ marginTop: 12 }}>Approval Gate</h4><div className="tool-form"><div className="tool-btn-row"><Btn2 t="Pending" dis={pend.loading} fn={() => pend.run('/api/jarvis/pending')} />{pend.data?.pending?.[0] && <><Btn t="Approve" dis={ap.loading} fn={() => ap.run('/api/jarvis/approve', J({ token_id: pend.data.pending[0].id || '' }))} accent /><Btn2 t="Reject" dis={rj.loading} fn={() => rj.run('/api/jarvis/reject', J({ token_id: pend.data.pending[0].id || '', reason: 'manual' }))} /></>}</div></div><Res {...pend} /><h4 style={{ marginTop: 12 }}>Thought Stream</h4><div className="tool-form"><Inp v={fp} set={setFp} ph="File path..." /><Inp v={cmt} set={setCmt} ph="Comment..." /><div className="tool-btn-row"><Btn t="Add Comment" dis={cm.loading || !cmt.trim()} fn={() => cm.run('/api/jarvis/comment', J({ file_path: fp, comment: cmt.trim(), type: 'observation' }))} /><Btn2 t="All Comments" dis={cl.loading} fn={() => cl.run('/api/jarvis/comments')} /></div></div><Res {...cm} /><Res {...cl} /><div className="tool-btn-row" style={{ marginTop: 8 }}><Btn2 t="Save Env" dis={se.loading} fn={() => se.run('/api/jarvis/save-env', { method: 'POST' })} /><Btn2 t="System Online" dis={so.loading} fn={() => so.run('/api/jarvis/system-online', { method: 'POST' })} /></div><Res {...se} /><Res {...so} /></>) }

/* ── ORACLE ENGINE ───────────────────────────────────────────── */
function Oracle() { const [t, sT] = useState(''); const [c, sC] = useState(''); const [e, sE] = useState(''); const syn = useT(); const hs = useT(); const hc = useT(); const ha = useT(); const adv = useT(); const cg = useT(); const gap = useT(); const cp = useT(); return (<><div className="tool-form"><Inp v={t} set={sT} ph="Topic / thesis..." /><div className="tool-btn-row"><Btn t="Find Synthesis Bridges" dis={syn.loading || !t.trim()} fn={() => syn.run('/api/oracle/synthesis', J({ topic: t.trim() }))} /><Btn t="Detect Gaps" dis={gap.loading} fn={() => gap.run('/api/oracle/gaps', J({ graph: {} }))} /><Btn t="Committee Pushback" dis={cp.loading || !t.trim()} fn={() => cp.run('/api/oracle/committee-pushback', J({ thesis: t.trim() }))} /></div></div><Res {...syn} /><Res {...gap} /><Res {...cp} /><h4 style={{ marginTop: 12 }}>Heartbeat Monitor</h4><div className="tool-form"><div className="tool-btn-row"><Btn t="Start" dis={hs.loading} fn={() => hs.run('/api/oracle/heartbeat/start', { method: 'POST' })} /><Btn2 t="Check" dis={hc.loading} fn={() => hc.run('/api/oracle/heartbeat/check', { method: 'POST' })} /><Btn2 t="Alerts" dis={ha.loading} fn={() => ha.run('/api/oracle/heartbeat/alerts')} /></div></div><Res {...hs} /><Res {...hc} /><Res {...ha} /><h4 style={{ marginTop: 12 }}>Adversarial Search</h4><div className="tool-form"><Inp v={c} set={sC} ph="Cause..." /><Inp v={e} set={sE} ph="Effect..." /><div className="tool-btn-row"><Btn t="Adversarial Search" dis={adv.loading || !c.trim()} fn={() => adv.run('/api/oracle/adversarial', J({ cause: c.trim(), effect: e.trim() }))} /><Btn2 t="Library Causal Graph" dis={cg.loading} fn={() => cg.run('/api/oracle/causal-graph', { method: 'POST' })} /></div></div><Res {...adv} /><Res {...cg} /></>) }

/* ── ANTIGRAVITY ENGINE ──────────────────────────────────────── */
function AntigravityPanel() { const [i, sI] = useState(''); const [code, setCode] = useState(''); const [err, setErr] = useState(''); const ti = useT(); const ap = useT(); const sh = useT(); const rm = useT(); const di = useT(); const ag = useT(); const tc = useT(); const sk = useT(); const sl = useT(); return (<><div className="tool-form"><Inp v={i} set={sI} ph="Intent (e.g. 'regress turnout on income')..." /><div className="tool-btn-row"><Btn t="Tab to Intent" dis={ti.loading || !i.trim()} fn={() => ti.run('/api/antigrav/tab-to-intent', J({ intent: i.trim(), language: 'stata' }))} /><Btn t="Artifact Plan" dis={ap.loading || !i.trim()} fn={() => ap.run('/api/antigrav/artifact-plan', J({ intent: i.trim() }))} /><Btn t="Research Memo" dis={rm.loading || !i.trim()} fn={() => rm.run('/api/antigrav/research-memo', J({ intent: i.trim(), code, output: '' }))} /></div></div><Res {...ti} /><Res {...ap} /><Res {...rm} /><div className="tool-form"><Inp v={err} set={setErr} ph="Error message from script..." /><Tx v={code} set={setCode} ph="Code that errored..." /><Btn t="Self-Heal" dis={sh.loading || !err.trim()} fn={() => sh.run('/api/antigrav/self-heal', J({ error: err.trim(), code, language: 'stata' }))} /></div><Res {...sh} /><h4 style={{ marginTop: 12 }}>Mission Control</h4><div className="tool-form"><div className="tool-btn-row"><Btn t="Dispatch Agent" dis={di.loading || !i.trim()} fn={() => di.run('/api/antigrav/dispatch', J({ type: 'research', description: i.trim() }))} /><Btn2 t="List Agents" dis={ag.loading} fn={() => ag.run('/api/antigrav/agents')} /><Btn2 t="Thought Chain" dis={tc.loading} fn={() => tc.run('/api/antigrav/thought-chain')} /><Btn2 t="Skill Level" dis={sk.loading} fn={() => sk.run('/api/antigrav/skill')} /></div></div><Res {...di} /><Res {...ag} /><Res {...tc} /><Res {...sk} /><div className="tool-form"><div className="tool-btn-row"><Btn t="Learn from Code" dis={sl.loading || !code.trim()} fn={() => sl.run('/api/antigrav/skill/learn', J({ code, language: 'stata' }))} /><Btn2 t="Update Skill" dis={sk.loading} fn={() => sk.run('/api/antigrav/skill/update', J({}))} /></div></div><Res {...sl} /></>) }

/* ── RHYTHM ENGINE ───────────────────────────────────────────── */
function Rhythm() { const [sid, setSid] = useState(''); const sv = useT(); const rs = useT(); const ls = useT(); const qm = useT(); const tm = useT(); const ir = useT(); const hw = useT(); const ef = useT(); return (<><div className="tool-form"><Inp v={sid} set={setSid} ph="Session ID..." /><div className="tool-btn-row"><Btn t="Save State" dis={sv.loading || !sid.trim()} fn={() => sv.run('/api/rhythm/save-state', J({ session_id: sid.trim() }))} /><Btn t="Restore" dis={rs.loading || !sid.trim()} fn={() => rs.run('/api/rhythm/restore-state', J({ session_id: sid.trim() }))} /><Btn2 t="List States" dis={ls.loading} fn={() => ls.run('/api/rhythm/states')} /></div></div><Res {...sv} /><Res {...rs} /><Res {...ls} /><div className="tool-form"><div className="tool-btn-row"><Btn t="Quarterly Merge" dis={qm.loading} fn={() => qm.run('/api/rhythm/quarterly-merge', { method: 'POST' })} /><Btn t="Theory Map" dis={tm.loading} fn={() => tm.run('/api/rhythm/theory-map', J({}))} /><Btn t="Intel Report" dis={ir.loading} fn={() => ir.run('/api/rhythm/intel-report', { method: 'POST' })} /><Btn2 t="Hardware" dis={hw.loading} fn={() => hw.run('/api/rhythm/hardware')} /><Btn2 t="Efficiency" dis={ef.loading} fn={() => ef.run('/api/rhythm/efficiency', { method: 'POST' })} /></div></div><Res {...qm} /><Res {...tm} /><Res {...ir} /><Res {...hw} /><Res {...ef} /></>) }

/* ── RESEARCH TOOLS ──────────────────────────────────────────── */
function ResearchTools() { const [t, sT] = useState(''); const tu = useT(); const ex = useT(); const ocr = useT(); const rs = useT(); const sp = useT(); const sc = useT(); const lm = useT(); const md = useT(); const rm = useT(); const qu = useT(); const npu = useT(); const ss = useT(); const se = useT(); const sst = useT(); return (<><div className="tool-form"><Inp v={t} set={sT} ph="Text or topic..." /><div className="tool-btn-row"><Btn t="Tutor" dis={tu.loading || !t.trim()} fn={() => tu.run('/api/tutor', J({ prompt: t.trim() }))} /><Btn t="Explain Term" dis={ex.loading || !t.trim()} fn={() => ex.run('/api/explain-term', J({ term: t.trim() }))} /><Btn t="OCR" dis={ocr.loading} fn={() => ocr.run('/api/tools/ocr', J({ text: t.trim() }))} /><Btn t="Summarize" dis={rs.loading || !t.trim()} fn={() => rs.run('/api/tools/ring-summarize', J({ text: t.trim() }))} /></div><div className="tool-btn-row"><Btn t="Speculative" dis={sp.loading || !t.trim()} fn={() => sp.run('/api/tools/speculative', J({ query: t.trim() }))} /><Btn t="Scrape Citations" dis={sc.loading || !t.trim()} fn={() => sc.run('/api/tools/scrape-citations', J({ url: t.trim() }))} /><Btn t="Lit Map" dis={lm.loading || !t.trim()} fn={() => lm.run('/api/tools/lit-map', J({ topic: t.trim() }))} /><Btn2 t="Models" dis={md.loading} fn={() => md.run('/api/tools/models')} /><Btn2 t="Route Map" dis={rm.loading} fn={() => rm.run('/api/tools/route-map')} /></div></div><Res {...tu} /><Res {...ex} /><Res {...ocr} /><Res {...rs} /><Res {...sp} /><Res {...sc} /><Res {...lm} /><Res {...md} /><Res {...rm} /><h4 style={{ marginTop: 12 }}>Study Session</h4><div className="tool-form"><div className="tool-btn-row"><Btn t="Start Study" dis={ss.loading || !t.trim()} fn={() => ss.run('/api/tools/study/start', J({ topic: t.trim(), duration_min: 50 }))} /><Btn2 t="End Study" dis={se.loading} fn={() => se.run('/api/tools/study/end', { method: 'POST' })} /><Btn2 t="Status" dis={sst.loading} fn={() => sst.run('/api/tools/study/status')} /></div></div><Res {...ss} /><Res {...se} /><Res {...sst} /><div className="tool-form"><div className="tool-btn-row"><Btn2 t="Quantize" dis={qu.loading} fn={() => qu.run('/api/tools/quantize', J({}))} /><Btn2 t="NPU Tune" dis={npu.loading} fn={() => npu.run('/api/tools/npu/tune')} /></div></div><Res {...qu} /><Res {...npu} /></>) }

/* ── INFRASTRUCTURE ──────────────────────────────────────────── */
function Infra() { const cs = useT(); const ci = useT(); const ps = useT(); const qp = useT(); const ri = useT(); return (<><div className="tool-form"><div className="tool-btn-row"><Btn t="Cache Stats" dis={cs.loading} fn={() => cs.run('/api/infra/cache/stats')} /><Btn t="Invalidate Cache" dis={ci.loading} fn={() => ci.run('/api/infra/cache/invalidate', J({ pattern: '*' }))} /><Btn t="Parallel Search" dis={ps.loading} fn={() => ps.run('/api/infra/parallel-search', J({ query: 'test' }))} /><Btn2 t="Query Plan" dis={qp.loading} fn={() => qp.run('/api/infra/query-plan', J({ query: 'test' }))} /><Btn2 t="Reindex Scan" dis={ri.loading} fn={() => ri.run('/api/infra/reindex/scan', J({}))} /></div></div><Res {...cs} /><Res {...ci} /><Res {...ps} /><Res {...qp} /><Res {...ri} /></>) }

/* ── SECURITY ────────────────────────────────────────────────── */
function Security() { const sv = useT(); const si = useT(); const as_ = useT(); const aa = useT(); const db = useT(); const wp = useT(); const sl = useT(); const ll = useT(); return (<><div className="tool-form"><div className="tool-btn-row"><Btn t="Verify Soul" dis={sv.loading} fn={() => sv.run('/api/security/soul/verify')} /><Btn t="Init Soul" dis={si.loading} fn={() => si.run('/api/security/soul/init', { method: 'POST' })} /><Btn t="Dashboard" dis={db.loading} fn={() => db.run('/api/security/dashboard')} /></div><div className="tool-btn-row"><Btn2 t="Anomaly Stats" dis={as_.loading} fn={() => as_.run('/api/security/anomaly/stats')} /><Btn2 t="Anomaly Alerts" dis={aa.loading} fn={() => aa.run('/api/security/anomaly/alerts')} /><Btn2 t="List Logs" dis={ll.loading} fn={() => ll.run('/api/security/logs/list')} /><Btn2 t="Save Logs" dis={sl.loading} fn={() => sl.run('/api/security/logs/save', { method: 'POST' })} /><Btn2 t="Wipe" dis={wp.loading} fn={() => wp.run('/api/security/wipe', { method: 'POST' })} /></div></div><Res {...sv} /><Res {...si} /><Res {...db} /><Res {...as_} /><Res {...aa} /><Res {...ll} /><Res {...sl} /></>) }

/* ── COGNITIVE ENGINE ────────────────────────────────────────── */
function CognitiveExtras() { const [t, sT] = useState(''); const gr = useT(); const ps = useT(); const pl = useT(); const pa = useT(); const pr = useT(); const di = useT(); const cl = useT(); const ds = useT(); return (<><div className="tool-form"><Inp v={t} set={sT} ph="Query or text..." /><div className="tool-btn-row"><Btn t="Graph Retrieve" dis={gr.loading || !t.trim()} fn={() => gr.run('/api/cognitive/graph-retrieve', J({ query: t.trim() }))} /><Btn t="Switch Persona" dis={ps.loading || !t.trim()} fn={() => ps.run('/api/cognitive/persona/switch', J({ persona: t.trim() }))} /><Btn2 t="List Personas" dis={pl.loading} fn={() => pl.run('/api/cognitive/persona/list')} /><Btn2 t="Active Persona" dis={pa.loading} fn={() => pa.run('/api/cognitive/persona/active')} /></div><div className="tool-btn-row"><Btn t="Peer Review" dis={pr.loading || !t.trim()} fn={() => pr.run('/api/cognitive/peer-review', J({ text: t.trim() }))} /><Btn t="Discover" dis={di.loading || !t.trim()} fn={() => di.run('/api/cognitive/discover', J({ query: t.trim() }))} /><Btn t="Cross-Language" dis={cl.loading || !t.trim()} fn={() => cl.run('/api/cognitive/cross-language', J({ query: t.trim() }))} /><Btn2 t="Difficulty Scale" dis={ds.loading || !t.trim()} fn={() => ds.run('/api/cognitive/difficulty-scale', J({ text: t.trim() }))} /></div></div><Res {...gr} /><Res {...ps} /><Res {...pl} /><Res {...pa} /><Res {...pr} /><Res {...di} /><Res {...cl} /><Res {...ds} /></>) }

/* ── GUARDRAILS ──────────────────────────────────────────────── */
function Guardrails() { const [t, sT] = useState(''); const rg = useT(); const pd = useT(); const hk = useT(); const st = useT(); return (<><div className="tool-form"><Tx v={t} set={sT} ph="Response text or code to check..." /><div className="tool-btn-row"><Btn t="RAG Check" dis={rg.loading || !t.trim()} fn={() => rg.run('/api/guardrails/rag-check', J({ response: t.trim(), sources: [] }))} /><Btn t="Persona Audit" dis={pd.loading} fn={() => pd.run('/api/guardrails/persona-audit', J({ persona: '' }))} /><Btn t="Hawk Review" dis={hk.loading || !t.trim()} fn={() => hk.run('/api/guardrails/hawk', J({ code: t.trim() }))} /><Btn t="Stress Test" dis={st.loading} fn={() => st.run('/api/guardrails/stress-test', J({}))} /></div></div><Res {...rg} /><Res {...pd} /><Res {...hk} /><Res {...st} /></>) }

/* ── PIPELINES ───────────────────────────────────────────────── */
function Pipelines() { const [t, sT] = useState(''); const bg = useT(); const ee = useT(); const ip = useT(); const fb = useT(); const db_ = useT(); const ev = useT(); return (<><div className="tool-form"><Inp v={t} set={sT} ph="Text, URL, or query..." /><div className="tool-btn-row"><Btn t="Build Graph" dis={bg.loading} fn={() => bg.run('/api/pipelines/build-graph', J({}))} /><Btn t="Extract Entities" dis={ee.loading || !t.trim()} fn={() => ee.run('/api/pipelines/extract-entities', J({ text: t.trim() }))} /><Btn t="Ingest Papers" dis={ip.loading || !t.trim()} fn={() => ip.run('/api/pipelines/ingest-papers', J({ query: t.trim() }))} /></div><div className="tool-btn-row"><Btn t="Feedback Train" dis={fb.loading} fn={() => fb.run('/api/pipelines/feedback', J({}))} /><Btn t="Dual Brain" dis={db_.loading || !t.trim()} fn={() => db_.run('/api/pipelines/dual-brain', J({ query: t.trim() }))} /><Btn t="Run Eval" dis={ev.loading} fn={() => ev.run('/api/pipelines/eval', J({}))} /></div></div><Res {...bg} /><Res {...ee} /><Res {...ip} /><Res {...fb} /><Res {...db_} /><Res {...ev} /></>) }

/* ── TRAINING ────────────────────────────────────────────────── */
function Training() { const tq = useT(); const tb = useT(); const td = useT(); const tf = useT(); const dp = useT(); const tc = useT(); return (<><div className="tool-form"><div className="tool-btn-row"><Btn t="Quality" dis={tq.loading} fn={() => tq.run('/api/training/quality')} /><Btn t="Balance" dis={tb.loading} fn={() => tb.run('/api/training/balance')} /><Btn t="Dedup" dis={td.loading} fn={() => td.run('/api/training/dedup', { method: 'POST' })} /><Btn2 t="Fine-tune Check" dis={tf.loading} fn={() => tf.run('/api/training/finetune-check')} /><Btn2 t="DPO Prepare" dis={dp.loading} fn={() => dp.run('/api/training/dpo-prepare', { method: 'POST' })} /><Btn2 t="Costs" dis={tc.loading} fn={() => tc.run('/api/training/costs')} /></div></div><Res {...tq} /><Res {...tb} /><Res {...td} /><Res {...tf} /><Res {...dp} /><Res {...tc} /></>) }

/* ── REASONING ───────────────────────────────────────────────── */
function Reasoning() { const [t, sT] = useState(''); const cf = useT(); const pc = useT(); const ct = useT(); const sf = useT(); return (<><div className="tool-form"><Tx v={t} set={sT} ph="Text to analyze..." /><div className="tool-btn-row"><Btn t="Confidence" dis={cf.loading || !t.trim()} fn={() => cf.run('/api/confidence', J({ text: t.trim() }))} /><Btn t="Paragraph Confidence" dis={pc.loading || !t.trim()} fn={() => pc.run('/api/paragraph-confidence', J({ text: t.trim() }))} /><Btn t="Contradictions" dis={ct.loading || !t.trim()} fn={() => ct.run('/api/contradictions', J({ text: t.trim() }))} /><Btn2 t="Freshness" dis={sf.loading || !t.trim()} fn={() => sf.run('/api/source-freshness', J({ text: t.trim() }))} /></div></div><Res {...cf} /><Res {...pc} /><Res {...ct} /><Res {...sf} /></>) }

/* ── EXPORT ───────────────────────────────────────────────────── */
function Export() { const [s, sS] = useState(''); const r = useT(); const doE = (f: string) => { const t = s.split('\n').filter(x => x.trim()); r.run(`/api/export/${f}`, J({ sources: t.map(x => ({ title: x.trim() })) })) }; return (<><div className="tool-form"><Tx v={s} set={sS} ph="Source titles, one per line..." /><div className="tool-btn-row"><Btn t="RIS" dis={r.loading} fn={() => doE('ris')} /><Btn t="RefWorks" dis={r.loading} fn={() => doE('refworks')} /><Btn t="LaTeX" dis={r.loading} fn={() => doE('latex')} /><Btn t="Word" dis={r.loading} fn={() => doE('word')} /></div></div><Res {...r} /></>) }

/* ── COCKPIT ─────────────────────────────────────────────────── */
function CockpitTools() { const at = useT(); const tp = useT(); const cl = useT(); const cs = useT(); return (<><div className="tool-form"><div className="tool-btn-row"><Btn t="Build Atlas" dis={at.loading} fn={() => at.run('/api/cockpit/atlas', J({ sample_size: 2000 }))} /><Btn t="Topology" dis={tp.loading} fn={() => tp.run('/api/cockpit/topology', J({ cluster: 'APE' }))} /><Btn2 t="Clusters" dis={cl.loading} fn={() => cl.run('/api/cockpit/clusters')} /><Btn2 t="Status" dis={cs.loading} fn={() => cs.run('/api/cockpit/status')} /></div></div><Res {...at} /><Res {...tp} /><Res {...cl} /><Res {...cs} /></>) }

/* ── VAULT & SESSION ─────────────────────────────────────────── */
function Vault() { const [fn, setFn] = useState(''); const [ct, setCt] = useState(''); const vi = useT(); const vm = useT(); const vs = useT(); const sa = useT(); return (<><div className="tool-form"><div className="tool-btn-row"><Btn t="Init Vault" dis={vi.loading} fn={() => vi.run('/api/vault/init', { method: 'POST' })} /><Btn t="On Mount" dis={vm.loading} fn={() => vm.run('/api/vault/on-mount', { method: 'POST' })} /><Btn2 t="Archive Session" dis={sa.loading} fn={() => sa.run('/api/session/archive', J({}))} /></div></div><Res {...vi} /><Res {...vm} /><Res {...sa} /><h4 style={{ marginTop: 12 }}>Save Artefact</h4><div className="tool-form"><Inp v={fn} set={setFn} ph="Filename..." /><Tx v={ct} set={setCt} ph="Content to save..." /><Btn t="Save" dis={vs.loading || !ct.trim()} fn={() => vs.run('/api/vault/save-artefact', J({ filename: fn, content: ct.trim(), type: 'memo' }))} /></div><Res {...vs} /></>) }

/* ── SYSTEM EXTRAS ───────────────────────────────────────────── */
function SystemExtras() { const [q, sQ] = useState(''); const ds = useT(); const cp = useT(); return (<><div className="tool-form"><Inp v={q} set={sQ} ph="Discovery query..." /><div className="tool-btn-row"><Btn t="Discover" dis={ds.loading || !q.trim()} fn={() => ds.run('/api/discover', J({ query: q.trim() }))} /><Btn2 t="Compute Profile" dis={cp.loading} fn={() => cp.run('/api/compute_profile')} /></div></div><Res {...ds} /><Res {...cp} /></>) }

const TOOL_CATALOG = [
    { id: 'deep-dive', title: 'Deep Dive', desc: 'Autonomous literature review — runs in background', keywords: ['literature', 'review', 'research'] },
    { id: 'peer-review', title: 'Peer Review', desc: '6 AI personas critique your writing', keywords: ['critique', 'writing', 'manuscript'] },
    { id: 'causal-engine', title: 'Causal Engine', desc: 'Extract claims, build graphs, counterfactuals, forecast, stress test', keywords: ['causal', 'counterfactual', 'forecast'] },
    { id: 'oracle-engine', title: 'Oracle Engine', desc: 'Synthesis bridges, heartbeat monitor, adversarial search, committee pushback', keywords: ['oracle', 'adversarial', 'synthesis'] },
    { id: 'jarvis-layer', title: 'Jarvis Layer', desc: 'Ambient watcher, overnight sandbox, approval gate, thought streams', keywords: ['automation', 'watcher', 'approval'] },
    { id: 'antigravity-engine', title: 'Antigravity Engine', desc: 'Tab-to-intent, artifact plans, self-heal, mission control, research memos', keywords: ['coding', 'self-heal', 'mission'] },
    { id: 'simulation-deck', title: 'Simulation Deck', desc: 'ABM, game theory, synthetic controls, placebo tests', keywords: ['simulation', 'abm', 'synthetic control'] },
    { id: 'shadow-discovery', title: 'Shadow Discovery', desc: 'Find hidden confounding variables', keywords: ['confounders', 'bias'] },
    { id: 'vibe-coder', title: 'Vibe Coder', desc: 'AI data analysis — discover datasets, generate and execute code', keywords: ['data', 'code', 'datasets'] },
    { id: 'spaced-repetition', title: 'Spaced Repetition', desc: 'SM-2 flashcards — due cards, review, add, stats', keywords: ['flashcards', 'study'] },
    { id: 'socratic-engine', title: 'Socratic Engine', desc: 'Socratic questioning and evaluation', keywords: ['teaching', 'questions'] },
    { id: 'research-tools', title: 'Research Tools', desc: 'Tutor, explain, OCR, summarize, speculative, lit map, study sessions', keywords: ['ocr', 'summarize', 'tutor'] },
    { id: 'cognitive-engine', title: 'Cognitive Engine', desc: 'Graph retrieve, personas, peer review, discover, cross-language, difficulty', keywords: ['persona', 'cross-language'] },
    { id: 'rhythm-engine', title: 'Rhythm Engine', desc: 'Session states, quarterly merge, theory maps, intel reports', keywords: ['session', 'state', 'intel'] },
    { id: 'guardrails', title: 'Guardrails', desc: 'RAG check, persona audit, methodological hawk, stress test', keywords: ['safety', 'audit', 'rag'] },
    { id: 'pipelines', title: 'Pipelines', desc: 'Build graph, extract entities, ingest papers, dual brain, eval', keywords: ['pipeline', 'ingest', 'eval'] },
    { id: 'training', title: 'Training', desc: 'Quality, balance, dedup, fine-tune check, DPO prepare, costs', keywords: ['finetune', 'dpo', 'quality'] },
    { id: 'reasoning', title: 'Reasoning', desc: 'Confidence scoring, paragraph analysis, contradictions, freshness', keywords: ['confidence', 'contradictions'] },
    { id: 'infrastructure', title: 'Infrastructure', desc: 'Cache stats, invalidate, parallel search, query plan, reindex', keywords: ['cache', 'infra', 'reindex'] },
    { id: 'security', title: 'Security', desc: 'Soul verify and init, anomaly detection, dashboard, logs, wipe', keywords: ['security', 'anomaly', 'logs'] },
    { id: 'auto-maintenance', title: 'Auto-Maintenance', desc: 'Self-healing maintenance routines', keywords: ['maintenance', 'self-heal'] },
    { id: 'active-learning', title: 'Active Learning', desc: 'Review items the model is uncertain about', keywords: ['feedback', 'uncertain'] },
    { id: 'cockpit-tools', title: 'Cockpit Tools', desc: 'Atlas builder, topology, cluster map, status', keywords: ['atlas', 'topology'] },
    { id: 'vault-session', title: 'Vault and Session', desc: 'Init vault, drive mount, save artefacts, archive session', keywords: ['vault', 'archive', 'session'] },
    { id: 'system-extras', title: 'System Extras', desc: 'Discovery recommendations, compute profile', keywords: ['discover', 'profile'] },
    { id: 'export', title: 'Export', desc: 'RIS, RefWorks, LaTeX, Word', keywords: ['citation', 'latex', 'word'] },
] as const

const TOOL_QUICK_FILTERS = [
    { label: 'Methods', query: 'causal' },
    { label: 'Coding', query: 'code' },
    { label: 'Research', query: 'literature' },
    { label: 'Security', query: 'security' },
] as const

/* ═══════════════════ MAIN PANEL ═══════════════════════════════ */
export default function ToolsPanel() {
    usePanelTracker('Tools')
    const searchRef = useRef<HTMLInputElement>(null)
    const [query, setQuery] = useState('')
    const [cardAction, setCardAction] = useState<ToolCardAction>('none')
    const [actionTick, setActionTick] = useState(0)
    const { zoom: toolsZoom, zoomPercent: toolsZoomPercent, resetZoom: resetToolsZoom } = useTrackpadZoom({
        storageKey: 'edith_tools_zoom',
        min: 0.85,
        max: 1.4,
        step: 0.05,
        wheelFactor: 0.0018,
        initial: 1,
    })

    const normalizedQuery = query.trim().toLowerCase()
    const visibleCount = useMemo(() => {
        return TOOL_CATALOG.filter(tool => matchesTool(normalizedQuery, [tool.title, tool.desc, ...tool.keywords])).length
    }, [normalizedQuery])

    const triggerCardAction = (action: ToolCardAction) => {
        setCardAction(action)
        setActionTick(t => t + 1)
    }

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null
            const isEditable = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)

            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
                e.preventDefault()
                searchRef.current?.focus()
                searchRef.current?.select()
                return
            }

            if (e.key === '/' && !isEditable) {
                e.preventDefault()
                searchRef.current?.focus()
                return
            }

            if (e.key === 'Escape' && document.activeElement === searchRef.current) {
                setQuery('')
                searchRef.current?.blur()
            }
        }

        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [])

    return (
        <div className="tools-panel" style={{ ['--tools-zoom' as string]: String(toolsZoom) } as React.CSSProperties}>
            <div className="tools-panel__header">
                <h2>Vibe Coder</h2>
                <p className="tools-panel__subtitle">Describe what you need &mdash; code, analyze, simulate, and export</p>
                <div className="tools-panel__zoom">
                    <span>Pinch zoom: {toolsZoomPercent}%</span>
                    <button type="button" onClick={resetToolsZoom}>Reset</button>
                </div>
            </div>

            <div className="tools-panel__toolbar">
                <div className="tools-panel__search-wrap">
                    <input
                        ref={searchRef}
                        className="tool-input tools-panel__search"
                        placeholder="Filter tools by name, purpose, or capability (Press /)"
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                        aria-label="Filter tools"
                    />
                    {query.trim() && (
                        <button type="button" className="tools-panel__clear" onClick={() => setQuery('')}>
                            Clear
                        </button>
                    )}
                </div>
                <div className="tools-panel__toolbar-actions">
                    <button type="button" className="tool-btn tool-btn--secondary" onClick={() => triggerCardAction('open')}>
                        Expand visible
                    </button>
                    <button type="button" className="tool-btn tool-btn--secondary" onClick={() => triggerCardAction('close')}>
                        Collapse all
                    </button>
                    <span className="tools-panel__results">{visibleCount} / {TOOL_CATALOG.length} tools</span>
                </div>
            </div>

            <div className="tools-panel__chips">
                {TOOL_QUICK_FILTERS.map(filter => (
                    <button
                        key={filter.label}
                        type="button"
                        className={`tools-panel__chip ${query.trim().toLowerCase() === filter.query ? 'tools-panel__chip--active' : ''}`}
                        onClick={() => setQuery(prev => prev.trim().toLowerCase() === filter.query ? '' : filter.query)}
                    >
                        {filter.label}
                    </button>
                ))}
            </div>

            <div className="tools-panel__grid">
                <Card id="deep-dive" title="Deep Dive" desc="Autonomous literature review — runs in background" keywords={["literature", "review", "research"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><DeepDive /></Card>
                <Card id="peer-review" title="Peer Review" desc="6 AI personas critique your writing" keywords={["critique", "writing", "manuscript"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><PeerReview /></Card>
                <Card id="causal-engine" title="Causal Engine" desc="Extract claims, build graphs, counterfactuals, forecast, stress test" keywords={["causal", "counterfactual", "forecast"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><CausalEngine /></Card>
                <Card id="oracle-engine" title="Oracle Engine" desc="Synthesis bridges, heartbeat monitor, adversarial search, committee pushback" keywords={["oracle", "adversarial", "synthesis"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><Oracle /></Card>
                <Card id="jarvis-layer" title="Jarvis Layer" desc="Ambient watcher, overnight sandbox, approval gate, thought streams" keywords={["automation", "watcher", "approval"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><Jarvis /></Card>
                <Card id="antigravity-engine" title="Antigravity Engine" desc="Tab-to-intent, artifact plans, self-heal, mission control, research memos" keywords={["coding", "self-heal", "mission"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><AntigravityPanel /></Card>
                <Card id="simulation-deck" title="Simulation Deck" desc="ABM, game theory, synthetic controls, placebo tests" keywords={["simulation", "abm", "synthetic control"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><SimDeck /></Card>
                <Card id="shadow-discovery" title="Shadow Discovery" desc="Find hidden confounding variables" keywords={["confounders", "bias"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><Shadow /></Card>
                <Card id="vibe-coder" title="Vibe Coder" desc="AI data analysis — discover datasets, generate and execute code" keywords={["data", "code", "datasets"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><VibeCoder /></Card>
                <Card id="spaced-repetition" title="Spaced Repetition" desc="SM-2 flashcards — due cards, review, add, stats" keywords={["flashcards", "study"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><SpacedRep /></Card>
                <Card id="socratic-engine" title="Socratic Engine" desc="Socratic questioning and evaluation" keywords={["teaching", "questions"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><Socratic /></Card>
                <Card id="research-tools" title="Research Tools" desc="Tutor, explain, OCR, summarize, speculative, lit map, study sessions" keywords={["ocr", "summarize", "tutor"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><ResearchTools /></Card>
                <Card id="cognitive-engine" title="Cognitive Engine" desc="Graph retrieve, personas, peer review, discover, cross-language, difficulty" keywords={["persona", "cross-language"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><CognitiveExtras /></Card>
                <Card id="rhythm-engine" title="Rhythm Engine" desc="Session states, quarterly merge, theory maps, intel reports" keywords={["session", "state", "intel"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><Rhythm /></Card>
                <Card id="guardrails" title="Guardrails" desc="RAG check, persona audit, methodological hawk, stress test" keywords={["safety", "audit", "rag"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><Guardrails /></Card>
                <Card id="pipelines" title="Pipelines" desc="Build graph, extract entities, ingest papers, dual brain, eval" keywords={["pipeline", "ingest", "eval"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><Pipelines /></Card>
                <Card id="training" title="Training" desc="Quality, balance, dedup, fine-tune check, DPO prepare, costs" keywords={["finetune", "dpo", "quality"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><Training /></Card>
                <Card id="reasoning" title="Reasoning" desc="Confidence scoring, paragraph analysis, contradictions, freshness" keywords={["confidence", "contradictions"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><Reasoning /></Card>
                <Card id="infrastructure" title="Infrastructure" desc="Cache stats, invalidate, parallel search, query plan, reindex" keywords={["cache", "infra", "reindex"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><Infra /></Card>
                <Card id="security" title="Security" desc="Soul verify and init, anomaly detection, dashboard, logs, wipe" keywords={["security", "anomaly", "logs"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><Security /></Card>
                <Card id="auto-maintenance" title="Auto-Maintenance" desc="Self-healing maintenance routines" keywords={["maintenance", "self-heal"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><Maintenance /></Card>
                <Card id="active-learning" title="Active Learning" desc="Review items the model is uncertain about" keywords={["feedback", "uncertain"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><ActiveLearning /></Card>
                <Card id="cockpit-tools" title="Cockpit Tools" desc="Atlas builder, topology, cluster map, status" keywords={["atlas", "topology"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><CockpitTools /></Card>
                <Card id="vault-session" title="Vault and Session" desc="Init vault, drive mount, save artefacts, archive session" keywords={["vault", "archive", "session"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><Vault /></Card>
                <Card id="system-extras" title="System Extras" desc="Discovery recommendations, compute profile" keywords={["discover", "profile"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><SystemExtras /></Card>
                <Card id="export" title="Export" desc="RIS, RefWorks, LaTeX, Word" keywords={["citation", "latex", "word"]} query={normalizedQuery} action={cardAction} actionTick={actionTick}><Export /></Card>

                {visibleCount === 0 && (
                    <div className="tools-panel__empty">
                        <h3>No matching tools</h3>
                        <p>Try a broader term like \"security\", \"code\", \"research\", or clear the filter.</p>
                        <button type="button" className="tool-btn tool-btn--secondary" onClick={() => setQuery('')}>Show all tools</button>
                    </div>
                )}
            </div>
        </div>
    )
}
