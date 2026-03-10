import { useState, useEffect, useCallback, useMemo } from 'react'
import { useEdithStore } from '../store'

interface Run {
    id: string
    type: 'overnight' | 'automation' | 'dual_brain' | 'unknown'
    timestamp?: string | number
    gate_passed?: boolean
    token_tally?: { total: number; openai?: number; gemini?: number }
    steps?: Record<string, { ok: boolean; skipped?: boolean }>
    agreements?: number
    disagreements?: number
    new_training?: number
    status?: 'running' | 'completed' | 'failed'
    // §10.9: resource usage
    cpu_pct?: number
    memory_mb?: number
}

// §10.6: Run templates persistence
function loadRunTemplates(): { name: string; config: Record<string, unknown> }[] {
    try { return JSON.parse(localStorage.getItem('edith_run_templates') || '[]') } catch { return [] }
}
function saveRunTemplates(t: Record<string, unknown>[]) {
    try { localStorage.setItem('edith_run_templates', JSON.stringify(t)) } catch { /* offline fallback */ }
}

// §10.10: Archived runs
function loadArchivedRuns(): string[] {
    try { return JSON.parse(localStorage.getItem('edith_archived_runs') || '[]') } catch { return [] }
}
function saveArchivedRuns(ids: string[]) {
    try { localStorage.setItem('edith_archived_runs', JSON.stringify(ids)) } catch { /* offline fallback */ }
}

export default function RunsPanel() {
    const [runs, setRuns] = useState<Run[]>([])
    const [loading, setLoading] = useState(true)
    const [filter, setFilter] = useState<string>('all')
    const [expandedRun, setExpandedRun] = useState<string | null>(null)

    // §10.1: Live streaming
    const [liveLog, setLiveLog] = useState<string[]>([])
    const [showLive, setShowLive] = useState(false)

    // §10.2: Run comparison
    const [compareIds, setCompareIds] = useState<string[]>([])
    const [showCompare, setShowCompare] = useState(false)

    // §10.3: Scheduling
    const [showScheduler, setShowScheduler] = useState(false)
    const [scheduleQuery, setScheduleQuery] = useState('')
    const [scheduleCron, setScheduleCron] = useState('0 2 * * *')

    // §10.4: Cost trend
    const [showCostChart, setShowCostChart] = useState(false)

    // §10.5: Quality metrics
    const [showQuality, setShowQuality] = useState(false)

    // §10.6: Templates
    const [templates, setTemplates] = useState(loadRunTemplates)
    const [showTemplates, setShowTemplates] = useState(false)
    const [newTemplateName, setNewTemplateName] = useState('')

    // §10.7: Failure alerts
    const [dismissedAlerts, setDismissedAlerts] = useState<Set<string>>(new Set())

    // §10.8: Training data preview
    const [showTrainingPreview, setShowTrainingPreview] = useState<string | null>(null)

    // §10.10: Archiving
    const [archivedIds, setArchivedIds] = useState<Set<string>>(new Set(loadArchivedRuns()))
    const [showArchived, setShowArchived] = useState(false)

    // §NEW: Active Learning Queue
    const [activeLearning, setActiveLearning] = useState<{ query: string; confidence: number; answer: string }[]>([])
    const [showActiveLearning, setShowActiveLearning] = useState(false)

    // §NEW: Training Costs
    const [trainingCosts, setTrainingCosts] = useState<{ runs: Record<string, unknown>[]; total_cost: number; best_run: { eval_score?: number; name?: string;[k: string]: unknown } | null } | null>(null)
    const [showTrainingCosts, setShowTrainingCosts] = useState(false)

    // §CRUD: Training Data Browser
    const [trainingPairs, setTrainingPairs] = useState<{ id: string; prompt: string; chosen: string; rejected: string; source?: string }[]>([])
    const [showTrainingData, setShowTrainingData] = useState(false)
    const fetchTrainingPairs = useCallback(async () => {
        try { const r = await fetch('/api/training/pairs'); const d = await r.json(); setTrainingPairs(d.pairs || []) } catch { /* offline */ }
    }, [])

    const fetchRuns = useCallback(async () => {
        setLoading(true)
        try {
            const res = await fetch('/api/runs')
            const data = await res.json()
            setRuns(data.runs || [])
        } catch { /* */ }
        setLoading(false)
    }, [])

    useEffect(() => {
        fetchRuns()
        // Fetch active learning queue
        fetch('/api/active-learning').then(r => r.json()).then(d => setActiveLearning(d.pending || [])).catch(() => { })
        // Fetch training costs
        fetch('/api/training/costs').then(r => r.json()).then(d => setTrainingCosts(d)).catch(() => { })
    }, [fetchRuns])

    // §10.1: Poll for live logs when a run is active
    useEffect(() => {
        const activeRun = runs.find(r => r.status === 'running')
        if (!activeRun || !showLive) return
        const iv = setInterval(async () => {
            try {
                const res = await fetch(`/api/runs/${activeRun.id}/logs`)
                const data = await res.json()
                setLiveLog(data.lines || [])
            } catch { /* offline fallback */ }
        }, 2000)
        return () => clearInterval(iv)
    }, [runs, showLive])

    // Filter runs (exclude archived unless showing them)
    const visibleRuns = useMemo(() => {
        let r = showArchived ? runs.filter(r => archivedIds.has(r.id)) : runs.filter(r => !archivedIds.has(r.id))
        if (filter !== 'all') r = r.filter(run => run.type === filter)
        return r
    }, [runs, filter, archivedIds, showArchived])

    const runTypes = [...new Set(runs.map(r => r.type))]

    // Stats
    const activeRuns = runs.filter(r => !archivedIds.has(r.id))
    const totalTokens = activeRuns.reduce((s, r) => s + (r.token_tally?.total || 0), 0)
    const gatePassCount = activeRuns.filter(r => r.gate_passed === true).length
    const gateFailCount = activeRuns.filter(r => r.gate_passed === false).length
    const totalAgreements = activeRuns.reduce((s, r) => s + (r.agreements || 0), 0)
    const totalTraining = activeRuns.reduce((s, r) => s + (r.new_training || 0), 0)

    // §10.7: Failed runs needing alerts — auto-dismiss stale failures when no active training
    const hasActiveRun = runs.some(r => r.status === 'running')
    const failedRuns = hasActiveRun
        ? runs.filter(r => r.gate_passed === false && !dismissedAlerts.has(r.id) && !archivedIds.has(r.id))
        : [] // Don't show failure alerts when nothing is actively running — avoids stale noise

    // §10.4: Cost data for chart (SVG sparkline)
    const costData = useMemo(() => activeRuns.map(r => r.token_tally?.total || 0).slice(-20), [activeRuns])

    // §10.5: Quality metrics
    const qualityStats = useMemo(() => {
        const dualRuns = activeRuns.filter(r => r.type === 'dual_brain')
        const totalAg = dualRuns.reduce((s, r) => s + (r.agreements || 0), 0)
        const totalDis = dualRuns.reduce((s, r) => s + (r.disagreements || 0), 0)
        const consensusRate = totalAg + totalDis > 0 ? (totalAg / (totalAg + totalDis) * 100).toFixed(1) : '0'
        return { totalAg, totalDis, consensusRate, totalTraining: dualRuns.reduce((s, r) => s + (r.new_training || 0), 0), count: dualRuns.length }
    }, [activeRuns])

    const formatDate = (ts?: string | number) => {
        if (!ts) return '-'
        try {
            let raw = typeof ts === 'number' ? ts * 1000 : ts
            if (typeof raw === 'string' && /^\d{8}T\d{6}Z?$/.test(raw)) {
                const s = raw.replace('Z', '')
                raw = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(9, 11)}:${s.slice(11, 13)}:${s.slice(13, 15)}Z`
            }
            const d = new Date(raw)
            if (isNaN(d.getTime())) return String(ts)
            return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        } catch { return String(ts) }
    }

    const formatTokens = (n: number) => {
        if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`
        if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
        return String(n)
    }

    const typeLabel = (t: string) => t.replace(/_/g, ' ')

    // §10.10: Archive/unarchive
    const toggleArchive = (id: string) => {
        setArchivedIds(prev => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id); else next.add(id)
            saveArchivedRuns([...next])
            return next
        })
    }

    // §10.6: Save template
    const saveTemplate = () => {
        if (!newTemplateName.trim()) return
        const updated = [...templates, { name: newTemplateName, config: { filter, schedule: scheduleCron } }]
        setTemplates(updated)
        saveRunTemplates(updated)
        setNewTemplateName('')
    }

    // §10.2: Toggle compare
    const toggleCompareRun = (id: string) => {
        setCompareIds(prev => {
            if (prev.includes(id)) return prev.filter(x => x !== id)
            if (prev.length >= 2) return [prev[1], id]
            return [...prev, id]
        })
    }

    // §10.3: Schedule run
    const scheduleRun = async () => {
        try {
            await fetch('/api/runs/schedule', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query: scheduleQuery, cron: scheduleCron }),
            })
        } catch { /* offline fallback */ }
        setShowScheduler(false)
    }

    // §10.7: Retry failed run
    const retryRun = async (id: string) => {
        try {
            await fetch(`/api/runs/${id}/retry`, { method: 'POST' })
            setDismissedAlerts(prev => new Set([...prev, id]))
            fetchRuns()
        } catch { /* offline fallback */ }
    }

    // Render sparkline SVG
    const renderSparkline = (values: number[], color: string, w = 120, h = 30) => {
        if (values.length < 2) return null
        const max = Math.max(...values, 1)
        const points = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - (v / max) * h}`).join(' ')
        return <svg width={w} height={h}><polyline points={points} fill="none" stroke={color} strokeWidth="1.5" /></svg>
    }

    // Get two runs for comparison
    const compareRuns = compareIds.map(id => runs.find(r => r.id === id)).filter(Boolean) as Run[]

    return (
        <div className="runs-panel">
            <div className="runs-header">
                <h2>Runs</h2>
                <span className="runs-count">{activeRuns.length} runs</span>
                <div className="runs-filter-tabs">
                    <button className={`runs-tab ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>All</button>
                    {runTypes.map(t => (
                        <button key={t} className={`runs-tab ${filter === t ? 'active' : ''}`} onClick={() => setFilter(t)}>{typeLabel(t)}</button>
                    ))}
                </div>
                <div className="runs-header-actions">
                    <button className="runs-refresh-btn" onClick={fetchRuns}>Refresh</button>
                    <button className={`runs-tab ${showArchived ? 'active' : ''}`} onClick={() => setShowArchived(!showArchived)}>
                        {showArchived ? 'Active' : 'Archived'}
                    </button>
                </div>
            </div>

            {/* §10.7: Failure alerts */}
            {failedRuns.length > 0 && !showArchived && (
                <div className="runs-alerts">
                    {failedRuns.slice(0, 3).map(r => (
                        <div key={r.id} className="runs-alert">
                            <span> Run <strong>{r.id.slice(0, 8)}</strong> failed ({typeLabel(r.type)})</span>
                            <button className="runs-alert-btn" onClick={() => retryRun(r.id)}> Retry</button>
                            <button className="runs-alert-btn" onClick={() => setDismissedAlerts(prev => new Set([...prev, r.id]))}></button>
                        </div>
                    ))}
                </div>
            )}

            {/* Stats row */}
            <div className="runs-stats">
                <div className="runs-stat">
                    <span className="runs-stat__value">{formatTokens(totalTokens)}</span>
                    <span className="runs-stat__label">Total Tokens</span>
                </div>
                <div className="runs-stat">
                    <span className="runs-stat__value runs-stat__value--ok">{gatePassCount}</span>
                    <span className="runs-stat__label">Gates Passed</span>
                </div>
                <div className="runs-stat">
                    <span className="runs-stat__value runs-stat__value--err">{gateFailCount}</span>
                    <span className="runs-stat__label">Gates Failed</span>
                </div>
                <div className="runs-stat">
                    <span className="runs-stat__value">{totalAgreements}</span>
                    <span className="runs-stat__label">Agreements</span>
                </div>
                <div className="runs-stat">
                    <span className="runs-stat__value runs-stat__value--accent">{totalTraining}</span>
                    <span className="runs-stat__label">Training Pairs</span>
                </div>
            </div>

            {/* Toolbar */}
            <div className="runs-toolbar">
                <button className={`runs-tool-btn ${showLive ? 'active' : ''}`} onClick={() => setShowLive(!showLive)}> Live</button>
                <button className={`runs-tool-btn ${showCostChart ? 'active' : ''}`} onClick={() => setShowCostChart(!showCostChart)}> Cost</button>
                <button className={`runs-tool-btn ${showQuality ? 'active' : ''}`} onClick={() => setShowQuality(!showQuality)}> Quality</button>
                <button className={`runs-tool-btn ${showScheduler ? 'active' : ''}`} onClick={() => setShowScheduler(!showScheduler)}> Schedule</button>
                <button className={`runs-tool-btn ${showTemplates ? 'active' : ''}`} onClick={() => setShowTemplates(!showTemplates)}> Templates</button>
                <button className={`runs-tool-btn ${showActiveLearning ? 'active' : ''}`} onClick={() => setShowActiveLearning(!showActiveLearning)}> Review Queue{activeLearning.length > 0 ? ` (${activeLearning.length})` : ''}</button>
                <button className={`runs-tool-btn ${showTrainingCosts ? 'active' : ''}`} onClick={() => setShowTrainingCosts(!showTrainingCosts)}>Costs</button>
                <button className={`runs-tool-btn ${showTrainingData ? 'active' : ''}`} onClick={() => { setShowTrainingData(!showTrainingData); if (!showTrainingData) fetchTrainingPairs() }}>T.Data{trainingPairs.length > 0 ? ` (${trainingPairs.length})` : ''}</button>
                {compareIds.length > 0 && (
                    <button className="runs-tool-btn active" onClick={() => { setShowCompare(!showCompare) }}>
                        Compare ({compareIds.length})
                    </button>
                )}
                <span style={{ borderLeft: '1px solid var(--border-primary)', height: 20, margin: '0 4px' }} />
                <button className="runs-tool-btn" onClick={async () => { const t = useEdithStore.getState().addToast; try { await fetch('/api/pipelines/overnight', { method: 'POST' }); fetchRuns(); t('success', 'Overnight pipeline started') } catch { t('error', 'Overnight pipeline failed') } }}> Overnight</button>
                <button className="runs-tool-btn" onClick={async () => { const t = useEdithStore.getState().addToast; try { await fetch('/api/index/run', { method: 'POST' }); fetchRuns(); t('success', 'Re-indexing started') } catch { t('error', 'Re-index failed') } }}> Re-Index</button>
                <button className="runs-tool-btn" onClick={async () => { const t = useEdithStore.getState().addToast; try { await fetch('/api/pipelines/dual-brain', { method: 'POST' }); fetchRuns(); t('success', 'Dual-Brain pipeline started') } catch { t('error', 'Dual-Brain failed') } }}> Dual-Brain</button>
                <button className="runs-tool-btn" onClick={async () => { const t = useEdithStore.getState().addToast; try { await fetch('/api/training/trigger', { method: 'POST' }); fetchRuns(); t('success', 'Training triggered') } catch { t('error', 'Training trigger failed') } }}> Train</button>
                <button className="runs-tool-btn" onClick={async () => { const t = useEdithStore.getState().addToast; try { const r = await fetch('/api/training/quality'); const d = await r.json(); t('info', `Quality: ${JSON.stringify(d).slice(0, 200)}`) } catch { t('error', 'Quality data unavailable') } }}> Quality</button>
                <button className="runs-tool-btn" onClick={async () => { const t = useEdithStore.getState().addToast; try { const r = await fetch('/api/training/balance'); const d = await r.json(); t('info', `Balance: ${JSON.stringify(d).slice(0, 200)}`) } catch { t('error', 'Balance data unavailable') } }}> Balance</button>
                <button className="runs-tool-btn" onClick={async () => { const t = useEdithStore.getState().addToast; try { const r = await fetch('/api/training/finetune-check'); const d = await r.json(); t('info', `Fine-tune: ${d.status || 'unknown'} — ${d.fine_tuned_model || 'no model'}`) } catch { t('error', 'Fine-tune status unavailable') } }}> FT Status</button>
                <button className="runs-tool-btn" onClick={async () => { const t = useEdithStore.getState().addToast; try { await fetch('/api/training/dpo-prepare', { method: 'POST' }); t('success', 'DPO data prepared') } catch { t('error', 'DPO prep unavailable') } }}> DPO Prep</button>
                <button className="runs-tool-btn" onClick={async () => { const t = useEdithStore.getState().addToast; try { await fetch('/api/training/dedup', { method: 'POST' }); t('success', 'Training dedup complete') } catch { t('error', 'Dedup unavailable') } }}> T.Dedup</button>
                <button className="runs-tool-btn" onClick={async () => { const t = useEdithStore.getState().addToast; try { const r = await fetch('/api/index/health'); const d = await r.json(); t('info', `Index: ${d.status || 'ok'} — ${d.chunks || 0} chunks`) } catch { t('error', 'Index health unavailable') } }}> I.Health</button>
                <button className="runs-tool-btn" onClick={async () => { const t = useEdithStore.getState().addToast; try { await fetch('/api/index/pause', { method: 'POST' }); t('success', 'Indexing paused') } catch { t('error', 'Pause unavailable') } }}>⏸ Pause</button>
                <button className="runs-tool-btn" onClick={async () => { const t = useEdithStore.getState().addToast; try { await fetch('/api/index/resume', { method: 'POST' }); t('success', 'Indexing resumed') } catch { t('error', 'Resume unavailable') } }}>▶ Resume</button>
                <button className="runs-tool-btn" onClick={async () => { const t = useEdithStore.getState().addToast; try { await fetch('/api/ab-test', { method: 'POST' }); t('success', 'A/B test started') } catch { t('error', 'A/B test unavailable') } }}> A/B Test</button>
            </div>

            {/* §10.1: Live log streaming */}
            {showLive && (
                <div className="runs-live-log">
                    <h4> Live Run Stream</h4>
                    {liveLog.length === 0 ? (
                        <div className="runs-live-empty">No active run streaming. Start a run to see live output.</div>
                    ) : (
                        <pre className="runs-live-output">{liveLog.slice(-50).join('\n')}</pre>
                    )}
                </div>
            )}

            {/* §10.4: Cost trend chart */}
            {showCostChart && (
                <div className="runs-cost-chart">
                    <h4> Token Cost Trend</h4>
                    {renderSparkline(costData, '#d29922', 300, 60)}
                    <div className="runs-cost-labels">
                        <span>First: {formatTokens(costData[0] || 0)}</span>
                        <span>Latest: {formatTokens(costData[costData.length - 1] || 0)}</span>
                        <span>Avg: {formatTokens(Math.round(costData.reduce((s, v) => s + v, 0) / Math.max(costData.length, 1)))}</span>
                    </div>
                </div>
            )}

            {/* §10.5: Quality metrics dashboard */}
            {showQuality && (
                <div className="runs-quality-dash">
                    <h4> Quality Metrics (Dual Brain)</h4>
                    <div className="runs-quality-grid">
                        <div className="runs-quality-metric">
                            <span className="runs-quality-value">{qualityStats.consensusRate}%</span>
                            <span className="runs-quality-label">Consensus Rate</span>
                        </div>
                        <div className="runs-quality-metric">
                            <span className="runs-quality-value">{qualityStats.totalAg}</span>
                            <span className="runs-quality-label">Total Agreements</span>
                        </div>
                        <div className="runs-quality-metric">
                            <span className="runs-quality-value">{qualityStats.totalDis}</span>
                            <span className="runs-quality-label">Disagreements</span>
                        </div>
                        <div className="runs-quality-metric">
                            <span className="runs-quality-value">{qualityStats.totalTraining}</span>
                            <span className="runs-quality-label">DPO Pairs</span>
                        </div>
                    </div>
                </div>
            )}

            {/* §10.3: Scheduling UI */}
            {showScheduler && (
                <div className="runs-scheduler">
                    <h4> Schedule a Run</h4>
                    <div className="runs-scheduler-form">
                        <input className="runs-scheduler-input" placeholder="Query set or topic..." value={scheduleQuery}
                            onChange={e => setScheduleQuery(e.target.value)} />
                        <select className="runs-scheduler-select" value={scheduleCron} onChange={e => setScheduleCron(e.target.value)}>
                            <option value="0 2 * * *">Daily at 2 AM</option>
                            <option value="0 2 * * 0">Weekly (Sunday 2 AM)</option>
                            <option value="0 2 1 * *">Monthly (1st, 2 AM)</option>
                            <option value="0 */6 * * *">Every 6 hours</option>
                        </select>
                        <button className="runs-refresh-btn" onClick={scheduleRun} disabled={!scheduleQuery.trim()}>Schedule</button>
                    </div>
                </div>
            )}

            {/* §10.6: Templates */}
            {showTemplates && (
                <div className="runs-templates">
                    <h4> Run Templates</h4>
                    <div className="runs-template-create">
                        <input className="runs-scheduler-input" placeholder="Template name..." value={newTemplateName}
                            onChange={e => setNewTemplateName(e.target.value)} />
                        <button className="runs-refresh-btn" onClick={saveTemplate}>Save</button>
                    </div>
                    {templates.map((t, i) => (
                        <div key={i} className="runs-template-item">
                            <span>{t.name}</span>
                            <button className="runs-alert-btn" onClick={() => { setFilter((t.config as Record<string, string>).filter || 'all') }}>Load</button>
                            <button className="runs-alert-btn" onClick={() => {
                                const updated = templates.filter((_, j) => j !== i)
                                setTemplates(updated); saveRunTemplates(updated)
                            }}></button>
                        </div>
                    ))}
                </div>
            )}

            {/* §NEW: Active Learning Review Queue */}
            {showActiveLearning && (
                <div className="runs-quality-dash">
                    <h4> Active Learning — Low-Confidence Queries</h4>
                    {activeLearning.length === 0 ? (
                        <div className="runs-live-empty">No queries pending review. Winnie is confident in all recent answers.</div>
                    ) : (
                        <div className="runs-list">
                            {activeLearning.map((item, i) => (
                                <div key={i} className="run-card">
                                    <div className="run-card__header">
                                        <span className="run-card__type run-card__type--unknown">Confidence: {(item.confidence * 100).toFixed(0)}%</span>
                                        <span className="run-card__id" style={{ flex: 1 }}>{item.query}</span>
                                        <button className="runs-refresh-btn" onClick={async () => {
                                            await fetch('/api/active-learning/review', {
                                                method: 'POST', headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ query: item.query })
                                            })
                                            setActiveLearning(prev => prev.filter((_, j) => j !== i))
                                        }}> Reviewed</button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* §NEW: Training Cost Tracker */}
            {showTrainingCosts && trainingCosts && (
                <div className="runs-quality-dash">
                    <h4> Fine-Tuning Cost Summary</h4>
                    <div className="runs-quality-grid">
                        <div className="runs-quality-metric">
                            <span className="runs-quality-value">${trainingCosts.total_cost?.toFixed(2) || '0.00'}</span>
                            <span className="runs-quality-label">Total Cost</span>
                        </div>
                        <div className="runs-quality-metric">
                            <span className="runs-quality-value">{trainingCosts.runs?.length || 0}</span>
                            <span className="runs-quality-label">Fine-Tune Runs</span>
                        </div>
                        {trainingCosts.best_run && (
                            <div className="runs-quality-metric">
                                <span className="runs-quality-value">{((trainingCosts.best_run?.eval_score ?? 0) * 100).toFixed(0)}%</span>
                                <span className="runs-quality-label">Best Eval Score</span>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* §CRUD: Training Data Browser */}
            {showTrainingData && (
                <div className="runs-quality-dash">
                    <h4>Training Data — {trainingPairs.length} pairs</h4>
                    {trainingPairs.length === 0 ? (
                        <div className="runs-live-empty">No training pairs found. Run a dual-brain pipeline to generate some.</div>
                    ) : (
                        <div className="runs-list" style={{ maxHeight: 400, overflowY: 'auto' }}>
                            {trainingPairs.slice(0, 50).map((pair, i) => (
                                <div key={pair.id || i} className="run-card" style={{ padding: 10 }}>
                                    <div style={{ fontSize: 11, fontWeight: 600, marginBottom: 4 }}>Prompt: <span style={{ fontWeight: 400 }}>{(pair.prompt || '').slice(0, 120)}...</span></div>
                                    <div style={{ fontSize: 10, opacity: 0.7 }}>Chosen: {(pair.chosen || '').slice(0, 80)}...</div>
                                    <div style={{ fontSize: 10, opacity: 0.5 }}>Rejected: {(pair.rejected || '').slice(0, 80)}...</div>
                                    <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                                        <button className="runs-alert-btn" onClick={async () => {
                                            const newPrompt = prompt('Edit prompt:', pair.prompt)
                                            if (newPrompt === null) return
                                            await fetch('/api/training/pairs/edit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: pair.id, prompt: newPrompt }) })
                                            fetchTrainingPairs()
                                        }}>Edit</button>
                                        <button className="runs-alert-btn" style={{ color: '#f87171' }} onClick={async () => {
                                            if (!confirm('Delete this training pair?')) return
                                            await fetch('/api/training/pairs/delete', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: pair.id }) })
                                            fetchTrainingPairs()
                                        }}>Delete</button>
                                        {pair.source && <span style={{ fontSize: 9, opacity: 0.4, marginLeft: 'auto' }}>{pair.source}</span>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* §10.2: Run comparison */}
            {showCompare && compareRuns.length === 2 && (
                <div className="runs-comparison">
                    <h4> Run Comparison</h4>
                    <table className="runs-compare-table">
                        <thead><tr><th></th><th>{compareRuns[0].id.slice(0, 12)}</th><th>{compareRuns[1].id.slice(0, 12)}</th></tr></thead>
                        <tbody>
                            <tr><td>Type</td><td>{typeLabel(compareRuns[0].type)}</td><td>{typeLabel(compareRuns[1].type)}</td></tr>
                            <tr><td>Date</td><td>{formatDate(compareRuns[0].timestamp)}</td><td>{formatDate(compareRuns[1].timestamp)}</td></tr>
                            <tr><td>Tokens</td><td>{formatTokens(compareRuns[0].token_tally?.total || 0)}</td><td>{formatTokens(compareRuns[1].token_tally?.total || 0)}</td></tr>
                            <tr><td>Gate</td><td>{compareRuns[0].gate_passed ? '' : ''}</td><td>{compareRuns[1].gate_passed ? '' : ''}</td></tr>
                            <tr><td>Agreements</td><td>{compareRuns[0].agreements ?? '-'}</td><td>{compareRuns[1].agreements ?? '-'}</td></tr>
                            <tr><td>New Training</td><td>{compareRuns[0].new_training ?? '-'}</td><td>{compareRuns[1].new_training ?? '-'}</td></tr>
                        </tbody>
                    </table>
                </div>
            )}

            {loading ? (
                <div className="runs-loading">Loading run history...</div>
            ) : visibleRuns.length === 0 ? (
                <div className="runs-empty">
                    {showArchived ? 'No archived runs.' :
                        filter === 'all' ? 'No runs yet. Run the overnight loop or practice pipeline to see results here.' :
                            `No ${typeLabel(filter)} runs found.`}
                </div>
            ) : (
                <div className="runs-list">
                    {visibleRuns.map(run => {
                        const isExpanded = expandedRun === run.id
                        return (
                            <div key={run.id} className={`run-card run-card--${run.type} ${isExpanded ? 'run-card--expanded' : ''} ${compareIds.includes(run.id) ? 'run-card--comparing' : ''}`}>
                                <div className="run-card__header" onClick={() => setExpandedRun(isExpanded ? null : run.id)}>
                                    <span className="run-card__expand">{isExpanded ? 'v' : '>'}</span>
                                    <span className={`run-card__type run-card__type--${run.type}`}>{typeLabel(run.type)}</span>
                                    <span className="run-card__id">{run.id}</span>
                                    {run.status === 'running' && <span className="run-card__live-badge">● LIVE</span>}
                                    {run.gate_passed !== undefined && (
                                        <span className={`run-card__gate ${run.gate_passed ? 'passed' : 'failed'}`}>
                                            Gate: {run.gate_passed ? 'PASSED' : 'FAILED'}
                                        </span>
                                    )}
                                    {/* §10.2: Compare checkbox */}
                                    <button className={`run-card__compare-btn ${compareIds.includes(run.id) ? 'active' : ''}`}
                                        onClick={e => { e.stopPropagation(); toggleCompareRun(run.id) }}></button>
                                    {/* §10.10: Archive */}
                                    <button className="run-card__archive-btn" onClick={e => { e.stopPropagation(); toggleArchive(run.id) }}>
                                        {archivedIds.has(run.id) ? '' : ''}
                                    </button>
                                </div>
                                <div className="run-card__meta">
                                    <span>{formatDate(run.timestamp)}</span>
                                    {run.token_tally && <span className="run-card__tokens">{formatTokens(run.token_tally.total)} tokens</span>}
                                    {/* §10.9: Resource usage */}
                                    {run.cpu_pct !== undefined && <span className="run-card__resource">CPU: {run.cpu_pct}%</span>}
                                    {run.memory_mb !== undefined && <span className="run-card__resource">Mem: {run.memory_mb}MB</span>}
                                </div>

                                {isExpanded && (
                                    <div className="run-card__details">
                                        {run.token_tally && (
                                            <div className="run-card__detail-section">
                                                <h4>Token Usage</h4>
                                                <div className="run-card__token-breakdown">
                                                    <div className="run-card__token-bar">
                                                        <div className="run-card__token-bar-fill run-card__token-bar-fill--openai"
                                                            style={{ width: `${(run.token_tally.openai || 0) / Math.max(run.token_tally.total, 1) * 100}%` }} />
                                                        <div className="run-card__token-bar-fill run-card__token-bar-fill--gemini"
                                                            style={{ width: `${(run.token_tally.gemini || 0) / Math.max(run.token_tally.total, 1) * 100}%` }} />
                                                    </div>
                                                    <div className="run-card__token-legend">
                                                        {run.token_tally.openai !== undefined && (
                                                            <span className="run-card__token-label--openai">OpenAI: {formatTokens(run.token_tally.openai)}</span>
                                                        )}
                                                        {run.token_tally.gemini !== undefined && (
                                                            <span className="run-card__token-label--gemini">Gemini: {formatTokens(run.token_tally.gemini)}</span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {run.type === 'dual_brain' && (
                                            <div className="run-card__detail-section">
                                                <h4>Dual Brain Results</h4>
                                                <div className="run-card__dual-brain-grid">
                                                    <div className="run-card__metric">
                                                        <span className="run-card__metric-value run-card__agree">{run.agreements ?? '-'}</span>
                                                        <span className="run-card__metric-label">Agreements</span>
                                                    </div>
                                                    <div className="run-card__metric">
                                                        <span className="run-card__metric-value run-card__disagree">{run.disagreements ?? '-'}</span>
                                                        <span className="run-card__metric-label">Disagreements</span>
                                                    </div>
                                                    <div className="run-card__metric">
                                                        <span className="run-card__metric-value run-card__training">{run.new_training ?? '-'}</span>
                                                        <span className="run-card__metric-label">New Training</span>
                                                    </div>
                                                    {(run.agreements !== undefined && run.disagreements !== undefined) && (
                                                        <div className="run-card__metric">
                                                            <span className="run-card__metric-value">
                                                                {Math.round((run.agreements / Math.max(run.agreements + run.disagreements, 1)) * 100)}%
                                                            </span>
                                                            <span className="run-card__metric-label">Consensus Rate</span>
                                                        </div>
                                                    )}
                                                </div>
                                                {/* §10.8: Training data preview */}
                                                {run.new_training && run.new_training > 0 && (
                                                    <button className="run-card__training-preview-btn"
                                                        onClick={() => setShowTrainingPreview(showTrainingPreview === run.id ? null : run.id)}>
                                                        {showTrainingPreview === run.id ? 'Hide' : 'Preview'} Training Pairs
                                                    </button>
                                                )}
                                                {showTrainingPreview === run.id && (
                                                    <div className="run-card__training-preview">
                                                        <p className="run-card__training-note">
                                                            {run.new_training} DPO training pairs were generated from this run.
                                                            These will be used for the next fine-tuning cycle.
                                                        </p>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {run.steps && Object.keys(run.steps).length > 0 && (
                                            <div className="run-card__detail-section">
                                                <h4>Pipeline Steps</h4>
                                                <div className="run-card__steps">
                                                    {Object.entries(run.steps).map(([name, step]) => (
                                                        <div key={name} className={`run-card__step-detail ${step.ok ? 'ok' : step.skipped ? 'skipped' : 'failed'}`}>
                                                            <span className="run-card__step-dot" />
                                                            <span className="run-card__step-name">{name.replace(/_/g, ' ')}</span>
                                                            <span className="run-card__step-status">{step.ok ? 'Passed' : step.skipped ? 'Skipped' : 'Failed'}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                        <div className="run-card__detail-section" style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                                            <button className="runs-alert-btn" onClick={async () => {
                                                try {
                                                    const res = await fetch('/api/pipelines/eval', {
                                                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                                                        body: JSON.stringify({ run_id: run.id }),
                                                    })
                                                    const d = await res.json()
                                                    useEdithStore.getState().addToast('success', d.score != null ? `Score ${(d.score * 100).toFixed(0)}%` : d.status || 'Evaluation complete')
                                                } catch { useEdithStore.getState().addToast('error', 'Evaluation unavailable') }
                                            }}> Evaluate</button>
                                            <button className="runs-alert-btn" onClick={async () => {
                                                try {
                                                    await fetch('/api/pipelines/feedback', {
                                                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                                                        body: JSON.stringify({ run_id: run.id, rating: 'good' }),
                                                    })
                                                    useEdithStore.getState().addToast('success', 'Feedback recorded: good run')
                                                } catch { useEdithStore.getState().addToast('error', 'Feedback unavailable') }
                                            }}> Good Run</button>
                                            <button className="runs-alert-btn" onClick={async () => {
                                                try {
                                                    await fetch('/api/pipelines/feedback', {
                                                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                                                        body: JSON.stringify({ run_id: run.id, rating: 'bad' }),
                                                    })
                                                    useEdithStore.getState().addToast('info', 'Feedback recorded: needs improvement')
                                                } catch { useEdithStore.getState().addToast('error', 'Feedback unavailable') }
                                            }}> Bad Run</button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )
                    })}
                </div>
            )}
        </div>
    )
}
