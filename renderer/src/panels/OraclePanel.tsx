/**
 * Oracle Panel — Synthesis, Guardrails, Shadow Scan
 * ══════════════════════════════════════════════════
 * Routes: /api/oracle/*, /api/guardrails/*, /api/shadow/*,
 * /api/antigrav/*, /api/hybrid/*, /api/focus/*
 *
 * IMPROVEMENTS APPLIED:
 * useApiAction hook (loading states, error toasts, abort cleanup)
 * ActionButton (spinner, disabled during loading)
 * ResultDisplay (structured rendering, status badges)
 * Configurable polling via usePolling
 * Typed state instead of `any`
 */
import { useState, useCallback } from 'react'
import '../styles/lobe-panels.css'
import '../styles/citadel-light.css'
import '../styles/launch-readiness.css'
import { useApiAction, usePolling } from '../hooks/useApiAction'
import { ActionButton, ResultDisplay, EmptyState } from '../components/ActionComponents'

interface HeartbeatData {
    status?: string
    uptime?: string
    alive?: boolean
}

interface AlertItem {
    message?: string
    severity?: string
    timestamp?: string
}

export function OraclePanel() {
    const [heartbeat, setHeartbeat] = useState<HeartbeatData | null>(null)
    const [alerts, setAlerts] = useState<AlertItem[]>([])
    const [query, setQuery] = useState('')
    const [watchlist, setWatchlist] = useState<{ topic: string; keywords?: string[]; priority?: string; added_at?: string }[]>([])
    const [newWatchTopic, setNewWatchTopic] = useState('')
    const api = useApiAction({ showErrorToast: true })

    const fetchWatchlist = useCallback(async () => {
        try {
            const r = await fetch('/api/oracle/watchlist'); const d = await r.json()
            setWatchlist(d.topics || [])
        } catch { /* offline */ }
    }, [])

    const fetchState = useCallback(async () => {
        try {
            const [hb, al] = await Promise.all([
                fetch('/api/oracle/heartbeat/check').then(r => r.ok ? r.json() : null).catch(() => null),
                fetch('/api/oracle/heartbeat/alerts').then(r => r.ok ? r.json() : []).catch(() => []),
            ])
            setHeartbeat(hb)
            setAlerts(Array.isArray(al) ? al : al?.alerts || [])
            fetchWatchlist()
        } catch { /* backend offline — degrade gracefully */ }
    }, [])

    usePolling(fetchState, 15000)

    const action = useCallback(async (endpoint: string, body: Record<string, any> = {}) => {
        return api.execute(endpoint, { ...body, query, text: query })
    }, [api, query])

    return (
        <div role="region" data-panel-id="oracle" aria-label="Oracle Panel" className="lobe-panel citadel-light">
            <div className="lobe-panel__header">
                <div>
                    <div className="lobe-panel__title"> Oracle</div>
                    <div className="lobe-panel__subtitle">Synthesis engine, guardrails, shadow scanning, antigrav agents</div>
                </div>
                {heartbeat && <span className="lobe-chip lobe-chip--active"> {heartbeat.status || 'alive'}</span>}
            </div>

            {/* ── Heartbeat & Alerts ────────────────────────── */}
            <div className="lobe-card lobe-card--oracle">
                <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--oracle" /> Heartbeat</div>
                <div className="lobe-stat-row">
                    <div className="lobe-stat"><div className="lobe-stat__value">{alerts.length}</div><div className="lobe-stat__label">Alerts</div></div>
                    <div className="lobe-stat"><div className="lobe-stat__value">{heartbeat?.uptime || '—'}</div><div className="lobe-stat__label">Uptime</div></div>
                </div>
                <div style={{ marginTop: 8 }}>
                    <ActionButton label="Start Monitor" variant="oracle"
                        onClick={() => action('/api/oracle/heartbeat/start')} />
                </div>
                {alerts.length > 0 && (
                    <div className="lobe-log" style={{ marginTop: 8 }}>
                        {alerts.slice(0, 5).map((a, i) => (
                            <div key={i} className="lobe-log__entry">
                                {a.severity && <span style={{ color: a.severity === 'high' ? '#ef4444' : '#f59e0b', fontWeight: 600, marginRight: 4 }}>●</span>}
                                {typeof a === 'string' ? a : a.message || JSON.stringify(a)}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* ── Watchlist ─────────────────────────────────── */}
            <div className="lobe-card lobe-card--oracle">
                <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--oracle" /> Watchlist</div>
                <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                    <input value={newWatchTopic} onChange={e => setNewWatchTopic(e.target.value)} placeholder="Add research topic to monitor..."
                        style={{ flex: 1, padding: 6, border: '1px solid rgba(0,0,0,0.06)', borderRadius: 6, fontSize: 11, fontFamily: 'inherit', background: 'rgba(0,0,0,0.01)' }}
                        onKeyDown={e => e.key === 'Enter' && newWatchTopic.trim() && (async () => {
                            await fetch('/api/oracle/watchlist/add', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic: newWatchTopic.trim() }) })
                            setNewWatchTopic(''); fetchWatchlist()
                        })()} />
                    <ActionButton label="+ Add" variant="oracle" onClick={async () => {
                        if (!newWatchTopic.trim()) return
                        await fetch('/api/oracle/watchlist/add', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic: newWatchTopic.trim() }) })
                        setNewWatchTopic(''); fetchWatchlist()
                    }} />
                </div>
                {watchlist.length > 0 ? (
                    <ul className="lobe-route-list">
                        {watchlist.map((w, i) => (
                            <li key={i} className="lobe-route">
                                <span className="lobe-route__desc">{w.topic} {w.priority && <span style={{ fontSize: 9, opacity: 0.5 }}>({w.priority})</span>}</span>
                                <button onClick={async () => {
                                    await fetch('/api/oracle/watchlist/remove', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic: w.topic }) })
                                    fetchWatchlist()
                                }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#f87171', fontSize: 11, padding: '2px 6px' }} title="Remove">✕</button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <EmptyState icon="" title="No topics watched" description="Add research topics to monitor for new papers." />
                )}
            </div>

            {/* ── Oracle Actions ────────────────────────────── */}
            <div className="lobe-card lobe-card--oracle">
                <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--oracle" /> Oracle Actions</div>
                <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Enter claim, topic, or query..."
                    style={{ width: '100%', padding: 8, border: '1px solid rgba(0,0,0,0.06)', borderRadius: 8, fontSize: 11, fontFamily: 'inherit', background: 'rgba(0,0,0,0.01)', marginBottom: 8 }} />
                <ul className="lobe-route-list">
                    <li className="lobe-route"><span className="lobe-route__desc">Synthesis</span>
                        <ActionButton label="Run" variant="oracle" onClick={() => action('/api/oracle/synthesis')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Adversarial Check</span>
                        <ActionButton label="Run" variant="oracle" onClick={() => action('/api/oracle/adversarial')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Causal Graph</span>
                        <ActionButton label="Run" variant="oracle" onClick={() => action('/api/oracle/causal-graph')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Find Gaps</span>
                        <ActionButton label="Run" variant="oracle" onClick={() => action('/api/oracle/gaps')} /></li>
                </ul>
            </div>

            {/* ── Guardrails ──────────────────────────────── */}
            <div className="lobe-card lobe-card--oracle">
                <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--oracle" /> Guardrails</div>
                <ul className="lobe-route-list">
                    <li className="lobe-route"><span className="lobe-route__desc">RAG Check</span>
                        <ActionButton label="Run" variant="oracle" onClick={() => action('/api/guardrails/rag-check')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Persona Audit</span>
                        <ActionButton label="Run" variant="oracle" onClick={() => action('/api/guardrails/persona-audit')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Hawk Filter</span>
                        <ActionButton label="Run" variant="oracle" onClick={() => action('/api/guardrails/hawk')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Stress Test</span>
                        <ActionButton label="Run" variant="oracle" onClick={() => action('/api/guardrails/stress-test')} /></li>
                </ul>
            </div>

            {/* ── Shadow & Hybrid ──────────────────────────── */}
            <div className="lobe-card lobe-card--oracle">
                <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--oracle" /> Shadow & Hybrid</div>
                <ul className="lobe-route-list">
                    <li className="lobe-route"><span className="lobe-route__desc">Shadow Scan</span>
                        <ActionButton label="Scan" variant="oracle" onClick={() => action('/api/shadow/scan')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Hybrid Query</span>
                        <ActionButton label="Query" variant="oracle" onClick={() => action('/api/hybrid/query')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Hybrid Status</span>
                        <ActionButton label="Check" variant="oracle" onClick={() => api.execute('/api/hybrid/status', 'GET')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Focus Engage</span>
                        <ActionButton label="Engage" variant="oracle" onClick={() => action('/api/focus/engage')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Focus Disengage</span>
                        <ActionButton label="Off" variant="oracle" onClick={() => action('/api/focus/disengage')} /></li>
                </ul>
            </div>

            {/* ── Antigrav Agents ──────────────────────────── */}
            <div className="lobe-card lobe-card--full lobe-card--oracle">
                <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--oracle" /> Antigrav Agents</div>
                <ul className="lobe-route-list">
                    <li className="lobe-route"><span className="lobe-route__desc">Agent List</span>
                        <ActionButton label="View" variant="oracle" onClick={() => api.execute('/api/antigrav/agents', 'GET')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Thought Chain</span>
                        <ActionButton label="Run" variant="oracle" onClick={() => action('/api/antigrav/thought-chain')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Research Memo</span>
                        <ActionButton label="Generate" variant="oracle" onClick={() => action('/api/antigrav/research-memo')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Artifact Plan</span>
                        <ActionButton label="Plan" variant="oracle" onClick={() => action('/api/antigrav/artifact-plan')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Learn Skill</span>
                        <ActionButton label="Learn" variant="oracle" onClick={() => action('/api/antigrav/skill/learn')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">View Skills</span>
                        <ActionButton label="View" variant="oracle" onClick={() => api.execute('/api/antigrav/skill', 'GET')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Update Skill</span>
                        <ActionButton label="Update" variant="oracle" onClick={() => action('/api/antigrav/skill/update')} /></li>
                </ul>
            </div>

            {/* ── Result ────────────────────────────────────── */}
            <ResultDisplay data={api.data} error={api.error} loading={api.loading} endpoint={api.endpoint} variant="oracle" />
        </div>
    )
}

export default OraclePanel
