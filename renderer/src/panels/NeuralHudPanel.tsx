/**
 * Neural Health HUD — Real-Time Brain Dashboard
 * ═══════════════════════════════════════════════
 * 9 live sections polling /api/hud/snapshot every 5s:
 * 1. Brain State Ring — overall cognitive state
 * 2. Lobe Status Grid — Thalamus, Hippocampus, Cortex, REM
 * 3. Bolt SSD Gauge — storage + connection health
 * 4. Synapse Health — confidence network strength
 * 5. Weak Claims — truth maintenance alerts
 * 6. Paradigm Toggle — switch theoretical lens
 * 7. Logic Pulse — connectome audit wiggle/glow/dim
 * 8. Metabolic Stream — Bolt throughput + prefetcher activity
 * 9. Ghost Alert — omitted variables from REM engine
 */

import { useEffect, useState, useCallback, useMemo } from 'react'
import '../styles/neural-hud.css'
import '../styles/citadel-light.css'
import '../styles/hud-dark.css'
import { usePanelTracker, useExport } from '../hooks/usePanelImprovements'

/* ─── Types ────────────────────────────────────────────────────── */

interface BrainState {
    state?: string
    lobes?: Record<string, { status: string; activity: number; last_fire?: string }>
    uptime?: number
}

interface SynapseState {
    status?: string
    node_count?: number
    edge_count?: number
    network_strength?: number
    avg_confidence?: number
}

interface BoltState {
    connected?: boolean
    path?: string
    total_gb?: number
    used_gb?: number
    free_gb?: number
}

interface WeakClaim {
    claim?: string
    confidence?: number
    source?: string
}

interface AuditState {
    last_claim?: string
    hud_action?: 'glow' | 'wiggle' | 'dim' | 'none'
    confidence?: number
    issues?: { type: string; severity: string }[]
    contradictions?: { source: string; excerpt: string }[]
}

interface GhostVariable {
    variable_name?: string
    reason?: string
    source?: string
    model_affected?: string
    severity?: string
    data_available?: boolean
}

interface MetabolicStreamData {
    throughput_mbps?: number
    max_throughput_mbps?: number
    prefetching?: boolean
    prefetch_target?: string
    ram_loaded_gb?: number
    ram_total_gb?: number
}

interface HudSnapshot {
    timestamp?: number
    formatted_time?: string
    brain?: BrainState
    synapse?: SynapseState
    connectome?: { status?: string; claims_audited?: number }
    dreams?: { status?: string; last_dream?: string; dream_count?: number }
    graph?: { status?: string; total_nodes?: number; total_edges?: number }
    bolt?: BoltState
    weak_claims?: WeakClaim[]
    vitals?: { cpu_percent?: number; memory_percent?: number; disk_temp?: string }
    paradigm?: { active?: string; description?: string }
    audit?: AuditState
    ghosts?: GhostVariable[]
    metabolic_stream?: MetabolicStreamData
}

/* ─── Constants ────────────────────────────────────────────────── */

const POLL_INTERVAL = 15000
const RING_RADIUS = 48
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

const STATE_COLORS: Record<string, string> = {
    active: '#00e5ff',
    dreaming: '#b388ff',
    idle: '#ffab40',
    offline: '#ff5252',
}

const PARADIGMS = [
    { id: 'institutionalist', name: 'Institutionalist', desc: 'Structures, rules, path dependence' },
    { id: 'behavioralist', name: 'Behavioralist', desc: 'Individual behavior, surveys, psychology' },
    { id: 'rational_choice', name: 'Rational Choice', desc: 'Game theory, utility maximization' },
    { id: 'historical', name: 'Historical', desc: 'Process tracing, critical junctures' },
]

const DEFAULT_LOBES = [
    { key: 'thalamus', label: 'Thalamus', icon: '' },
    { key: 'hippocampus', label: 'Hippocampus', icon: '' },
    { key: 'prefrontal_cortex', label: 'Cortex', icon: '' },
    { key: 'rem', label: 'REM', icon: '' },
]

const PULSE_BAR_COUNT = 24

/* ─── Helpers ──────────────────────────────────────────────────── */

function pct(value: number, max: number): number {
    if (!max) return 0
    return Math.min(100, Math.max(0, (value / max) * 100))
}

function ringOffset(percent: number): number {
    return RING_CIRCUMFERENCE * (1 - percent / 100)
}

function formatUptime(seconds?: number): string {
    if (!seconds) return '—'
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    return h > 0 ? `${h}h ${m}m` : `${m}m`
}

/* ═══════════════════════════════════════════════════════════════════
 Component
 ═══════════════════════════════════════════════════════════════════ */

export function NeuralHudPanel() {
    usePanelTracker('NeuralHUD')
    const { exportJSON, exportCSV } = useExport()
    const [data, setData] = useState<HudSnapshot>({})
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [activeParadigm, setActiveParadigm] = useState('institutionalist')

    // §LAUNCH: Dark mode toggle
    const [darkMode, setDarkMode] = useState(() => {
        try { return localStorage.getItem('hud_dark') === 'true' } catch { return false }
    })
    const toggleDarkMode = useCallback(() => {
        setDarkMode(prev => {
            const next = !prev
            try { localStorage.setItem('hud_dark', String(next)) } catch { /* offline fallback */ }
            return next
        })
    }, [])

    // §LAUNCH: Metric history for sparklines (last 30 snapshots)
    const [metricHistory, setMetricHistory] = useState<{
        activity: number[]; boltUsed: number[]; networkStrength: number[]; timestamps: number[]
    }>({ activity: [], boltUsed: [], networkStrength: [], timestamps: [] })

    // §LAUNCH: Threshold alerts
    // §LAUNCH: Expandable lobe detail
    const [expandedLobe, setExpandedLobe] = useState<string | null>(null)

    const [alerts, setAlerts] = useState<string[]>([])

    /* ── Fetch snapshot ──────────────────────────────────────── */
    const fetchSnapshot = useCallback(async () => {
        try {
            const res = await fetch('/api/hud/snapshot')
            if (!res.ok) throw new Error(`HTTP ${res.status}`)
            const snap: HudSnapshot = await res.json()
            setData(snap)
            if (snap.paradigm?.active) setActiveParadigm(snap.paradigm.active)
            setError(null)

            // §LAUNCH: Track metric history for sparklines
            setMetricHistory(prev => {
                const act = snap.brain?.state === 'active' ? 85 : snap.brain?.state === 'dreaming' ? 40 : 15
                const bUsed = snap.bolt?.total_gb ? (snap.bolt.used_gb || 0) / snap.bolt.total_gb * 100 : 0
                const ns = (snap.synapse?.network_strength || 0) * 100
                return {
                    activity: [...prev.activity.slice(-29), act],
                    boltUsed: [...prev.boltUsed.slice(-29), bUsed],
                    networkStrength: [...prev.networkStrength.slice(-29), ns],
                    timestamps: [...prev.timestamps.slice(-29), Date.now()],
                }
            })

            // §LAUNCH: Threshold alerts
            const newAlerts: string[] = []
            if (snap.bolt?.free_gb !== undefined && snap.bolt?.total_gb && snap.bolt.free_gb / snap.bolt.total_gb < 0.15) {
                newAlerts.push(` Bolt storage low: ${snap.bolt.free_gb.toFixed(1)}GB free`)
            }
            if (snap.audit?.confidence !== undefined && snap.audit.confidence < 0.5) {
                newAlerts.push(` Audit confidence dropped to ${Math.round(snap.audit.confidence * 100)}%`)
            }
            if ((snap.ghosts?.length || 0) > 3) {
                newAlerts.push(` ${snap.ghosts?.length} ghost variables detected`)
            }
            setAlerts(newAlerts)
        } catch (e: any) {
            setError(e.message || 'Failed to connect')
        } finally {
            setLoading(false)
        }
    }, [])

    /* ── HUD/Monitor API state ── */
    const [vitals, setVitals] = useState<Record<string, any> | null>(null)
    const [masterHud, setMasterHud] = useState<Record<string, any> | null>(null)
    const [overnightReport, setOvernightReport] = useState<Record<string, any> | null>(null)
    const [integrityStatus, setIntegrityStatus] = useState<Record<string, any> | null>(null)

    const fetchVitals = useCallback(async () => {
        try {
            const res = await fetch('/api/monitor/vitals')
            if (res.ok) setVitals(await res.json())
        } catch { /* offline */ }
    }, [])

    const fetchHudHtml = useCallback(async () => {
        try { const r = await fetch('/api/hud/html'); if (r.ok) return (await r.json()).html || '' } catch { /* offline fallback */ }
        return ''
    }, [])

    const fetchMasterHud = useCallback(async () => {
        try {
            const res = await fetch('/api/master/hud')
            if (res.ok) setMasterHud(await res.json())
        } catch { /* offline */ }
    }, [])

    const fetchOvernightReport = useCallback(async () => {
        try {
            const res = await fetch('/api/monitor/overnight')
            if (res.ok) setOvernightReport(await res.json())
        } catch { /* offline */ }
    }, [])

    const checkIntegrity = useCallback(async () => {
        try {
            const res = await fetch('/api/monitor/integrity')
            if (res.ok) setIntegrityStatus(await res.json())
        } catch { /* offline */ }
    }, [])

    const fetchMonitorReport = useCallback(async () => {
        try {
            const res = await fetch('/api/monitor/report')
            if (res.ok) return await res.json()
        } catch { /* offline */ }
        return null
    }, [])

    useEffect(() => {
        fetchSnapshot()
        const id = setInterval(fetchSnapshot, POLL_INTERVAL)
        return () => clearInterval(id)
    }, [fetchSnapshot])

    // Auto-fetch monitor APIs on mount
    useEffect(() => {
        fetchVitals()
        fetchMasterHud()
        checkIntegrity()
    }, [fetchVitals, fetchMasterHud, checkIntegrity])

    /* ── Paradigm toggle ─────────────────────────────────────── */
    const toggleParadigm = async (paradigm: string) => {
        setActiveParadigm(paradigm)
        try {
            await fetch('/api/monitor/paradigm', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ paradigm }),
            })
            setTimeout(fetchSnapshot, 300)
        } catch {
            // optimistic UI
        }
    }

    /* ── Derived state ───────────────────────────────────────── */
    const brainState = data.brain?.state || 'offline'
    const stateColor = STATE_COLORS[brainState] || STATE_COLORS.offline
    const brainActivity = brainState === 'active' ? 85 : brainState === 'dreaming' ? 40 : brainState === 'idle' ? 15 : 0

    const bolt = data.bolt || {}
    const boltPct = bolt.total_gb ? pct(bolt.used_gb || 0, bolt.total_gb) : 0

    const synapse = data.synapse || {}
    const networkStrength = (synapse.network_strength || 0) * 100
    const avgConfidence = (synapse.avg_confidence || 0) * 100

    const audit = data.audit || {}
    const hudAction = audit.hud_action || 'none'
    const auditConfidence = audit.confidence ?? 1

    const metabolic = data.metabolic_stream || {}
    const throughputPct = metabolic.max_throughput_mbps
        ? pct(metabolic.throughput_mbps || 0, metabolic.max_throughput_mbps) : 0

    const ghosts = data.ghosts || []

    // Generate pseudo-random waveform bar heights from confidence
    const pulseBars = useMemo(() => {
        const seed = Math.floor(auditConfidence * 1000)
        return Array.from({ length: PULSE_BAR_COUNT }, (_, i) => {
            const h = (Math.sin(seed + i * 0.7) * 0.3 + 0.5 + Math.cos(i * 1.3) * 0.2) * auditConfidence
            return Math.max(0.08, Math.min(1, h))
        })
    }, [auditConfidence])

    // Derive bioluminescent state from system data
    const bioState = useMemo(() => {
        if (hudAction === 'wiggle' || hudAction === 'dim') return 'contradiction'
        if ((data.dreams?.dream_count ?? 0) > 0 && data.dreams?.status === 'active') return 'discovery'
        if (throughputPct > 60) return 'flow'
        return 'idle'
    }, [hudAction, data.dreams, throughputPct])

    return (
        <div role="region" data-panel-id="hud" aria-label="Neural HUD" className={`neural-hud citadel-light bio-state--${bioState}${darkMode ? ' neural-hud--dark' : ''}`}>
            {/* §LAUNCH: Threshold alert banner */}
            {alerts.length > 0 && (
                <div className="neural-hud__alerts" role="alert">
                    {alerts.map((a, i) => <div key={i} className="neural-hud__alert">{a}</div>)}
                </div>
            )}

            {/* ── Header ──────────────────────────────────────────── */}
            <div className="neural-hud__header">
                <div className="neural-hud__title">
                    <span className="neural-hud__title-icon"></span>
                    Neural Health HUD
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button className="lobe-action" style={{ fontSize: 10, padding: '2px 8px' }} onClick={() => exportJSON(data, 'hud-snapshot')} aria-label="Export HUD snapshot">⬇ Export</button>
                    <button className="lobe-action" style={{ fontSize: 10, padding: '2px 8px' }} onClick={toggleDarkMode} aria-label="Toggle dark mode">{darkMode ? '' : ''}</button>
                    <span className="neural-hud__timestamp">
                        {data.formatted_time || '—'} · {loading ? 'syncing…' : error ? ' offline' : 'live'}
                    </span>
                </div>
            </div>

            {/* ── Grid ────────────────────────────────────────────── */}
            <div className="neural-hud__grid">

                {/* 1. Brain State Ring */}
                <div className="hud-card">
                    <div className="hud-card__title"> Brain State</div>
                    <div className="brain-ring">
                        <div className="brain-ring__svg-wrap">
                            <svg viewBox="0 0 120 120" width="120" height="120">
                                <circle className="brain-ring__circle-bg" cx="60" cy="60" r={RING_RADIUS} />
                                <circle
                                    className="brain-ring__circle-fg"
                                    cx="60" cy="60" r={RING_RADIUS}
                                    stroke={stateColor}
                                    strokeDasharray={RING_CIRCUMFERENCE}
                                    strokeDashoffset={ringOffset(brainActivity)}
                                    transform="rotate(-90 60 60)"
                                />
                            </svg>
                            <div className="brain-ring__label">
                                <div className={`brain-ring__state hud-status--${brainState}`}>
                                    {brainState.toUpperCase()}
                                </div>
                                <div className="brain-ring__sub">{brainActivity}% active</div>
                            </div>
                        </div>
                        <div className="brain-ring__details">
                            <div className="brain-ring__detail-row">
                                <span className="brain-ring__detail-label">Uptime</span>
                                <span className="brain-ring__detail-value">{formatUptime(data.brain?.uptime)}</span>
                            </div>
                            <div className="brain-ring__detail-row">
                                <span className="brain-ring__detail-label">Connectome</span>
                                <span className={`brain-ring__detail-value hud-status--${data.connectome?.status === 'online' ? 'active' : 'offline'}`}>
                                    {data.connectome?.status || 'offline'}
                                </span>
                            </div>
                            <div className="brain-ring__detail-row">
                                <span className="brain-ring__detail-label">Dreams</span>
                                <span className="brain-ring__detail-value">
                                    {data.dreams?.dream_count ?? 0} cycles
                                </span>
                            </div>
                            <div className="brain-ring__detail-row">
                                <span className="brain-ring__detail-label">Graph</span>
                                <span className="brain-ring__detail-value">
                                    {data.graph?.total_nodes ?? 0} nodes
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* 2. Lobe Status Grid */}
                <div className="hud-card">
                    <div className="hud-card__title"> Lobe Activity</div>
                    <div className="lobe-grid">
                        {DEFAULT_LOBES.map(lobe => {
                            const lobeData = data.brain?.lobes?.[lobe.key]
                            const activity = lobeData?.activity ?? 0
                            const isActive = lobeData?.status === 'active'
                            return (
                                <div key={lobe.key} className={`lobe-card ${isActive ? 'lobe-card--active' : ''}`}>
                                    <div className="lobe-card__name">{lobe.icon} {lobe.label}</div>
                                    <div className="lobe-card__status" style={{ color: isActive ? '#00e5ff' : 'var(--text-secondary)' }}>
                                        {activity > 0 ? `${Math.round(activity * 100)}%` : '—'}
                                    </div>
                                    <div className="lobe-card__sub">
                                        {lobeData?.status || 'idle'}
                                        {lobeData?.last_fire ? ` · ${lobeData.last_fire}` : ''}
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>

                {/* 7. Logic Pulse — Connectome Audit */}
                <div className="hud-card neural-hud__grid--wide">
                    <div className="hud-card__title"> Logic Pulse</div>
                    <div className={`logic-pulse logic-pulse--${hudAction}`}>
                        <div className="logic-pulse__waveform">
                            {pulseBars.map((h, i) => (
                                <div
                                    key={i}
                                    className="logic-pulse__bar"
                                    style={{ height: `${h * 100}%` }}
                                />
                            ))}
                        </div>
                        <div className="logic-pulse__verdict">
                            <div className="logic-pulse__confidence" style={{ color: stateColorForAction(hudAction) }}>
                                {(auditConfidence * 100).toFixed(0)}%
                            </div>
                            <div className="logic-pulse__action">{hudAction}</div>
                        </div>
                    </div>
                    {audit.last_claim && (
                        <div className="logic-pulse__last-claim">
                            Last claim: "{audit.last_claim}"
                        </div>
                    )}
                </div>

                {/* 3. Bolt SSD Gauge */}
                <div className="hud-card">
                    <div className="hud-card__title"> Oyen Bolt SSD</div>
                    <div className="bolt-gauge">
                        <svg className="bolt-gauge__arc-wrap" viewBox="0 0 100 60" width="100" height="60">
                            <path className="bolt-gauge__arc-bg" d="M 10 55 A 40 40 0 0 1 90 55" />
                            <path
                                className="bolt-gauge__arc-fg"
                                d="M 10 55 A 40 40 0 0 1 90 55"
                                stroke={boltPct > 90 ? '#ff5252' : boltPct > 75 ? '#ffab40' : '#69f0ae'}
                                strokeDasharray={`${(boltPct / 100) * 126} 126`}
                            />
                        </svg>
                        <div className="bolt-gauge__info">
                            <div className="bolt-gauge__label">
                                {bolt.used_gb?.toFixed(0) ?? '—'} / {bolt.total_gb?.toFixed(0) ?? '—'} GB
                            </div>
                            <div className={`bolt-gauge__status ${bolt.connected ? 'bolt-gauge__status--connected' : 'bolt-gauge__status--disconnected'}`}>
                                {bolt.connected ? '● Connected' : '○ Disconnected'}
                            </div>
                            {bolt.free_gb !== undefined && (
                                <div className="bolt-gauge__stat">{bolt.free_gb.toFixed(1)} GB free</div>
                            )}
                        </div>
                    </div>
                </div>

                {/* 8. Metabolic Stream — Bolt Throughput */}
                <div className="hud-card">
                    <div className="hud-card__title"> Metabolic Stream</div>
                    <div className="metabolic-stream">
                        <div className="metabolic-stream__flow">
                            <div className="metabolic-stream__pipe">
                                <div
                                    className="metabolic-stream__pipe-fill"
                                    style={{ width: `${throughputPct}%` }}
                                />
                            </div>
                            <div className="metabolic-stream__speed">
                                {metabolic.throughput_mbps?.toFixed(0) ?? '—'} MB/s
                            </div>
                        </div>
                        <div className="metabolic-stream__label-row">
                            <span>Bolt → M4 RAM</span>
                            <span>
                                {metabolic.ram_loaded_gb?.toFixed(1) ?? '—'} / {metabolic.ram_total_gb?.toFixed(0) ?? '—'} GB loaded
                            </span>
                        </div>
                        {metabolic.prefetching && (
                            <div className="metabolic-stream__prefetch">
                                <span className="metabolic-stream__prefetch-dot" />
                                Prefetching: {metabolic.prefetch_target || 'ancestral knowledge'}
                            </div>
                        )}
                    </div>
                </div>

                {/* 4. Synapse Health */}
                <div className="hud-card">
                    <div className="hud-card__title"> Synapse Network</div>
                    <div className="synapse-health__bar-wrap">
                        <SynapseBar label="Network" value={networkStrength} color="#00e5ff" />
                        <SynapseBar label="Confidence" value={avgConfidence} color="#b388ff" />
                        <SynapseBar label="Nodes" value={pct(synapse.node_count || 0, 500)} color="#69f0ae" suffix={`${synapse.node_count ?? 0}`} />
                        <SynapseBar label="Edges" value={pct(synapse.edge_count || 0, 2000)} color="#ffab40" suffix={`${synapse.edge_count ?? 0}`} />
                    </div>
                </div>

                {/* 9. Ghost Alert — Omitted Variables */}
                <div className="hud-card">
                    <div className="hud-card__title"> Ghost Variables</div>
                    {ghosts.length > 0 ? (
                        <div className="ghost-alert__list">
                            {ghosts.slice(0, 5).map((g, i) => (
                                <div key={i} className="ghost-card">
                                    <span className="ghost-card__icon"></span>
                                    <div className="ghost-card__body">
                                        <div className="ghost-card__variable">{g.variable_name || 'Unknown'}</div>
                                        <div className="ghost-card__reason">{g.reason || 'Potential omitted variable detected'}</div>
                                        {g.model_affected && (
                                            <div className="ghost-card__reason" style={{ marginTop: 2 }}>
                                                Model: {g.model_affected}
                                            </div>
                                        )}
                                        {g.severity && (
                                            <span className={`ghost-card__severity ghost-card__severity--${g.severity}`}>
                                                {g.severity}
                                            </span>
                                        )}
                                        {g.data_available && (
                                            <span className="ghost-card__severity ghost-card__severity--low" style={{ marginLeft: 6 }}>
                                                data on Bolt
                                            </span>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="ghost-alert__empty">
                            No ghost variables detected. Your models look clean.
                        </div>
                    )}
                </div>

                {/* 5. Weak Claims */}
                <div className="hud-card neural-hud__grid--wide">
                    <div className="hud-card__title"> Truth Maintenance — Weak Claims</div>
                    {(data.weak_claims?.length ?? 0) > 0 ? (
                        <div className="weak-claims__list">
                            {data.weak_claims!.map((claim, i) => (
                                <div key={i} className="weak-claim">
                                    <span className="weak-claim__icon"></span>
                                    <span className="weak-claim__text">
                                        {claim.claim || 'Unknown claim'}
                                        {claim.confidence !== undefined && (
                                            <span style={{ color: '#ffab40', marginLeft: 8, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>
                                                {(claim.confidence * 100).toFixed(0)}%
                                            </span>
                                        )}
                                        {claim.source && (
                                            <span style={{ color: 'var(--text-secondary)', marginLeft: 8, fontSize: 10 }}>
                                                — {claim.source}
                                            </span>
                                        )}
                                    </span>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="weak-claims__empty">
                            All claims above confidence threshold — no weak signals detected.
                        </div>
                    )}
                </div>

                {/* 6. Paradigm Toggle */}
                <div className="hud-card neural-hud__grid--wide">
                    <div className="hud-card__title"> Theoretical Paradigm</div>
                    <div className="paradigm-grid">
                        {PARADIGMS.map(p => (
                            <button
                                key={p.id}
                                className={`paradigm-btn ${activeParadigm === p.id ? 'paradigm-btn--active' : ''}`}
                                onClick={() => toggleParadigm(p.id)}
                            >
                                <span className="paradigm-btn__name">{p.name}</span>
                                <span className="paradigm-btn__desc">{p.desc}</span>
                            </button>
                        ))}
                    </div>
                </div>

            </div>
        </div>
    )
}

/* ═══════════════════════════════════════════════════════════════════
 Sub-Components
 ═══════════════════════════════════════════════════════════════════ */

function SynapseBar({ label, value, color, suffix }: {
    label: string; value: number; color: string; suffix?: string
}) {
    return (
        <div className="synapse-bar">
            <span className="synapse-bar__label">{label}</span>
            <div className="synapse-bar__track">
                <div
                    className="synapse-bar__fill"
                    style={{ width: `${Math.min(100, value)}%`, background: color }}
                />
            </div>
            <span className="synapse-bar__value" style={{ color }}>
                {suffix || `${Math.round(value)}%`}
            </span>
        </div>
    )
}

function stateColorForAction(action: string): string {
    switch (action) {
        case 'glow': return '#00e5ff'
        case 'wiggle': return '#ffab40'
        case 'dim': return '#ff5252'
        default: return 'var(--text-secondary)'
    }
}

export default NeuralHudPanel
