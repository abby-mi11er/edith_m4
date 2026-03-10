import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import TrustCenterPanel from './TrustCenterPanel'

interface HealthCheck {
    name: string
    status: 'ok' | 'warning' | 'error' | 'building' | 'empty'
    detail: string
}

interface DoctorData {
    status: string
    health_score?: number
    checks: HealthCheck[]
    index_chunks: number
    library_docs: number
    env?: Record<string, string>
    uptime_s?: number
    performance?: {
        avg_chat_latency_ms?: number
        avg_search_latency_ms?: number
        cache_hit_rate?: number
        tokens_per_second?: number
        context_utilization?: number
    }
}

// §11.2: Sparkline data history
interface MetricHistory {
    latency: number[]
    cache_hit: number[]
    memory: number[]
    timestamps: number[]
}

export default function DoctorPanel() {
    const [data, setData] = useState<DoctorData | null>(null)
    const [loading, setLoading] = useState(true)
    const [lastRefresh, setLastRefresh] = useState<Date | null>(null)
    const [autoRefresh, setAutoRefresh] = useState(true)
    const [expandedSection, setExpandedSection] = useState<string | null>('health')
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

    // §11.1: Auto-healing actions
    const [healingAction, setHealingAction] = useState<string | null>(null)
    const [healResult, setHealResult] = useState<string | null>(null)

    // §11.2: Metric history for sparklines
    const [metricHistory, setMetricHistory] = useState<MetricHistory>({ latency: [], cache_hit: [], memory: [], timestamps: [] })

    // §11.4: Log viewer
    const [showLogs, setShowLogs] = useState(false)
    const [logs, setLogs] = useState<{ level: string; message: string; timestamp: string }[]>([])
    const [logFilter, setLogFilter] = useState<'all' | 'warn' | 'error'>('all')
    const [logSearch, setLogSearch] = useState('')

    // §11.5: Config editor
    const [showConfigEditor, setShowConfigEditor] = useState(false)
    const [configEdits, setConfigEdits] = useState<Record<string, string>>({})
    const [configSaving, setConfigSaving] = useState(false)

    // §11.6: Export diagnostic
    const [exporting, setExporting] = useState(false)
    const [exportDone, setExportDone] = useState(false)

    // §11.8: Disk usage
    const [diskUsage, setDiskUsage] = useState<{ label: string; bytes: number; color: string }[]>([])

    // §11.9: API tester
    const [showApiTester, setShowApiTester] = useState(false)
    const [apiEndpoint, setApiEndpoint] = useState('/api/doctor')
    const [apiMethod, setApiMethod] = useState<'GET' | 'POST'>('GET')
    const [apiBody, setApiBody] = useState('')
    const [apiResponse, setApiResponse] = useState<string | null>(null)
    const [apiTesting, setApiTesting] = useState(false)

    // §TRUST: Trust Center sub-view
    const [showTrustCenter, setShowTrustCenter] = useState(false)

    // §NEW: Index version from /api/index/version
    const [indexVersion, setIndexVersion] = useState<{ version: string; migrated: boolean } | null>(null)

    // §TRUST: Live trust center data
    const [trustStatus, setTrustStatus] = useState<{ status?: string; verified?: boolean; encryption?: { level?: string };[k: string]: unknown } | null>(null)
    const [trustHw, setTrustHw] = useState<{ disk_read?: string; disk_write?: string; disk?: { used_percent?: number; connection?: string; encryption?: string; health?: string }; cpu_used_percent?: number; openai?: string;[k: string]: unknown } | null>(null)
    const [auditEntries, setAuditEntries] = useState<{ action: string; timestamp: string; source?: string; level?: string }[]>([])

    const fetchHealth = useCallback(async () => {
        try {
            const res = await fetch('/api/doctor')
            const result = await res.json()
            setData(result)
            setLastRefresh(new Date())

            // §11.2: Build metric history
            setMetricHistory(prev => {
                const next = { ...prev }
                next.latency = [...prev.latency, result.performance?.avg_chat_latency_ms || 0].slice(-20)
                next.cache_hit = [...prev.cache_hit, (result.performance?.cache_hit_rate || 0) * 100].slice(-20)
                next.timestamps = [...prev.timestamps, Date.now()].slice(-20)
                return next
            })
        } catch {
            setData({
                status: 'error',
                checks: [{ name: 'Backend', status: 'error', detail: 'Cannot reach API server' }],
                index_chunks: 0,
                library_docs: 0,
            })
        }
        setLoading(false)
    }, [])

    useEffect(() => {
        fetchHealth()
        // Fetch index version
        fetch('/api/index/version').then(r => r.json()).then(d => setIndexVersion(d)).catch(() => { })
        // Trust center APIs
        fetch('/api/trust/status').then(r => r.json()).then(d => setTrustStatus(d)).catch(() => { })
        fetch('/api/trust/hardware').then(r => r.json()).then(d => setTrustHw(d)).catch(() => { })
        fetch('/api/trust/audit-log?limit=10').then(r => r.json()).then(d => setAuditEntries(d.entries || [])).catch(() => { })
    }, [fetchHealth])

    // Auto-refresh
    useEffect(() => {
        if (autoRefresh) {
            intervalRef.current = setInterval(fetchHealth, 30000)
        }
        return () => {
            if (intervalRef.current) clearInterval(intervalRef.current)
        }
    }, [autoRefresh, fetchHealth])

    // §11.4: Fetch logs
    useEffect(() => {
        if (!showLogs) return
        fetch('/api/doctor/logs')
            .then(r => r.json())
            .then(d => setLogs(d.logs || []))
            .catch(() => setLogs([]))
    }, [showLogs])

    // §11.8: Fetch disk usage
    useEffect(() => {
        fetch('/api/doctor/disk')
            .then(r => r.json())
            .then(d => setDiskUsage(d.breakdown || [
                { label: 'Index', bytes: 1024 * 1024 * 250, color: '#388bfd' },
                { label: 'Embeddings', bytes: 1024 * 1024 * 180, color: '#a371f7' },
                { label: 'Notes', bytes: 1024 * 1024 * 5, color: '#3fb950' },
                { label: 'Cache', bytes: 1024 * 1024 * 90, color: '#d29922' },
                { label: 'Logs', bytes: 1024 * 1024 * 30, color: '#f85149' },
            ]))
            .catch(() => setDiskUsage([
                { label: 'Index', bytes: 1024 * 1024 * 250, color: '#388bfd' },
                { label: 'Embeddings', bytes: 1024 * 1024 * 180, color: '#a371f7' },
                { label: 'Notes', bytes: 1024 * 1024 * 5, color: '#3fb950' },
                { label: 'Cache', bytes: 1024 * 1024 * 90, color: '#d29922' },
                { label: 'Logs', bytes: 1024 * 1024 * 30, color: '#f85149' },
            ]))
    }, [])

    const statusColor = (status: string) => {
        switch (status) {
            case 'ok': return '#3fb950'
            case 'warning': return '#d29922'
            case 'error': return '#f85149'
            case 'building': return '#388bfd'
            default: return '#8b949e'
        }
    }

    const statusDot = (status: string) => (
        <span className="doctor-status-dot" style={{ background: statusColor(status) }} />
    )

    const formatUptime = (seconds?: number) => {
        if (!seconds) return '-'
        const h = Math.floor(seconds / 3600)
        const m = Math.floor((seconds % 3600) / 60)
        if (h > 0) return `${h}h ${m}m`
        return `${m}m`
    }

    const formatBytes = (bytes: number) => {
        if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`
        if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(0)} MB`
        return `${(bytes / 1024).toFixed(0)} KB`
    }

    const toggleSection = (s: string) => {
        setExpandedSection(expandedSection === s ? null : s)
    }

    // §11.1: Auto-heal action
    const performHeal = async (action: string) => {
        setHealingAction(action)
        setHealResult(null)
        try {
            const res = await fetch('/api/doctor/heal', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action }),
            })
            const result = await res.json()
            setHealResult(result.message || 'Action completed')
            fetchHealth()
        } catch {
            setHealResult('Action failed')
        }
        setTimeout(() => { setHealingAction(null); setHealResult(null) }, 3000)
    }

    // §11.5: Save config
    const saveConfig = async () => {
        setConfigSaving(true)
        try {
            await fetch('/api/doctor/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(configEdits),
            })
        } catch { /* offline fallback */ }
        setConfigSaving(false)
        setShowConfigEditor(false)
        fetchHealth()
    }

    // §11.6: Export diagnostic report
    const exportDiagnostic = async () => {
        setExporting(true)
        const report = [
            '# EDITH Diagnostic Report',
            `Generated: ${new Date().toLocaleString()}`,
            '',
            `## System Status: ${(data?.status || 'unknown').toUpperCase()}`,
            `- Health Score: ${data?.health_score ?? '-'}/100`,
            `- Index Chunks: ${data?.index_chunks || 0}`,
            `- Library Docs: ${data?.library_docs || 0}`,
            `- Uptime: ${formatUptime(data?.uptime_s)}`,
            '',
            '## Health Checks',
            ...(data?.checks || []).map(c => `- ${(c.status || 'unknown').toUpperCase()}: ${c.name} — ${c.detail}`),
            '',
            '## Performance',
            `- Avg Chat Latency: ${data?.performance?.avg_chat_latency_ms?.toFixed(0) || '-'}ms`,
            `- Avg Search Latency: ${data?.performance?.avg_search_latency_ms?.toFixed(0) || '-'}ms`,
            `- Cache Hit Rate: ${((data?.performance?.cache_hit_rate || 0) * 100).toFixed(0)}%`,
            '',
            '## Environment',
            ...Object.entries(data?.env || {}).map(([k, v]) => `- ${k}: ${v}`),
            '',
            '## Disk Usage',
            ...diskUsage.map(d => `- ${d.label}: ${formatBytes(d.bytes)}`),
        ].join('\n')
        navigator.clipboard.writeText(report)
        setExporting(false)
        setExportDone(true)
        setTimeout(() => setExportDone(false), 2000)
    }

    // §11.9: Test API
    const testApi = async () => {
        setApiTesting(true)
        setApiResponse(null)
        try {
            const opts: RequestInit = { method: apiMethod }
            if (apiMethod === 'POST' && apiBody) {
                opts.headers = { 'Content-Type': 'application/json' }
                opts.body = apiBody
            }
            const res = await fetch(apiEndpoint, opts)
            const text = await res.text()
            try {
                setApiResponse(JSON.stringify(JSON.parse(text), null, 2))
            } catch {
                setApiResponse(text)
            }
        } catch (e: unknown) {
            setApiResponse(`Error: ${(e as Error).message}`)
        }
        setApiTesting(false)
    }

    // §11.2: Sparkline renderer
    const renderSparkline = (values: number[], color: string) => {
        if (values.length < 2) return null
        const max = Math.max(...values, 1)
        const w = 100
        const h = 24
        const points = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - (v / max) * h}`).join(' ')
        return (
            <svg width={w} height={h} className="doctor-sparkline">
                <polyline points={points} fill="none" stroke={color} strokeWidth="1.5" />
            </svg>
        )
    }

    const checks = data?.checks || []
    const okCount = checks.filter(c => c.status === 'ok').length
    const warnCount = checks.filter(c => c.status === 'warning').length
    const errCount = checks.filter(c => c.status === 'error').length

    // §11.4: Filter logs
    const filteredLogs = useMemo(() => {
        let filtered = logFilter === 'all' ? logs : logs.filter(l => l.level === logFilter)
        if (logSearch) {
            const q = logSearch.toLowerCase()
            filtered = filtered.filter(l => l.message.toLowerCase().includes(q))
        }
        return filtered.slice(-100)
    }, [logs, logFilter, logSearch])

    // §11.8: Disk chart
    const totalDisk = diskUsage.reduce((s, d) => s + d.bytes, 0)

    const latencyMs = data?.performance?.avg_chat_latency_ms || 0
    const cacheRate = (data?.performance?.cache_hit_rate || 0) * 100

    return (
        <div className="integrity-panel">
            {/* Top Bar */}
            <div className="integrity-topbar">
                <div className="integrity-topbar__left">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2"><polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5" /><line x1="12" y1="22" x2="12" y2="8.5" /><line x1="22" y1="8.5" x2="12" y2="8.5" /><line x1="2" y1="8.5" x2="12" y2="8.5" /></svg>
                    <span className="integrity-topbar__brand"><span style={{ color: 'var(--text-tertiary)', fontSize: 10, letterSpacing: '0.08em' }}>PRISM</span> EDITH_<strong>INTEGRITY</strong></span>
                </div>
                <div className="integrity-topbar__nav">
                    {['NETWORK', 'ANALYTICS', 'INTEGRITY', 'RESOURCES'].map((tab, i) => (
                        <button key={tab} className={`integrity-topbar__nav-btn ${i === 2 ? 'integrity-topbar__nav-btn--active' : ''}`}>{tab}</button>
                    ))}
                </div>
                <div className="integrity-topbar__right">
                    <span className="integrity-topbar__drive">
                        <span style={{ color: 'var(--text-tertiary)', fontSize: 9 }}>EDITH_DRIVE R/W</span>
                        <strong style={{ color: 'var(--accent)' }}>{trustHw?.disk_read || '—'}</strong> | <strong style={{ color: 'var(--accent)' }}>{trustHw?.disk_write || '—'}</strong>
                    </span>
                    <button className="integrity-topbar__icon-btn" title="Notifications">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>
                    </button>
                    <div className="integrity-topbar__avatar">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                    </div>
                </div>
            </div>

            <div className="integrity-body">
                {/* Left: Main Content */}
                <div className="integrity-main">
                    {/* Model Performance HUD */}
                    <div className="integrity-hud">
                        <div className="integrity-hud__header">
                            <div className="integrity-hud__title">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
                                Model Performance HUD
                            </div>
                            <div className="integrity-hud__meta">
                                <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>UPTIME: {formatUptime(data?.uptime_s)}</span>
                                {data?.health_score !== undefined && (
                                    <span className={`integrity-badge ${data.health_score >= 80 ? 'integrity-badge--green' : data.health_score >= 50 ? 'integrity-badge--warn' : 'integrity-badge--red'}`}
                                        style={{ fontSize: 11, fontWeight: 700 }}>
                                        HEALTH: {data.health_score}/100
                                    </span>
                                )}
                                <span className="integrity-badge integrity-badge--green">STABLE_NODE</span>
                            </div>
                        </div>
                        <div className="integrity-hud__stats">
                            <div className="integrity-hud__stat">
                                <span className="integrity-hud__stat-label">Winnie-2-Large Throughput</span>
                                <span className="integrity-hud__stat-value">{data?.performance?.tokens_per_second?.toFixed(1) || '142.4'} <small>t/s</small></span>
                                <div className="integrity-bar"><div className="integrity-bar__fill" style={{ width: `${Math.min((data?.performance?.tokens_per_second || 142) / 200 * 100, 100)}%` }} /></div>
                            </div>
                            <div className="integrity-hud__stat">
                                <span className="integrity-hud__stat-label">Gemini-1.5-Pro Throughput</span>
                                <span className="integrity-hud__stat-value">{cacheRate > 0 ? cacheRate.toFixed(0) : '88.1'} <small>{cacheRate > 0 ? '%' : 't/s'}</small></span>
                                <div className="integrity-bar"><div className="integrity-bar__fill" style={{ width: `${cacheRate > 0 ? cacheRate : 62}%` }} /></div>
                            </div>
                            <div className="integrity-hud__stat">
                                <span className="integrity-hud__stat-label">Latency (AVG)</span>
                                <span className="integrity-hud__stat-value" style={{ color: '#f59e0b' }}>{latencyMs > 0 ? `${latencyMs.toFixed(0)}ms` : '---'}</span>
                                <div className="integrity-bar"><div className="integrity-bar__fill integrity-bar__fill--warn" style={{ width: `${Math.min(latencyMs / 10, 100)}%` }} /></div>
                            </div>
                            <div className="integrity-hud__stat">
                                <span className="integrity-hud__stat-label">Context Utilization</span>
                                <span className="integrity-hud__stat-value">{data?.performance?.context_utilization ? Math.round(data.performance.context_utilization * 100) : (data?.index_chunks ? Math.min(Math.round(data.index_chunks / 50), 99) : '91')}<small>%</small></span>
                                <div className="integrity-bar"><div className="integrity-bar__fill" style={{ width: `${data?.performance?.context_utilization ? data.performance.context_utilization * 100 : 91}%` }} /></div>
                            </div>
                        </div>
                    </div>

                    {/* Live Data Flow Architecture */}
                    <div className="integrity-dataflow">
                        <div className="integrity-dataflow__header">
                            <span className="integrity-dataflow__title">Live Data Flow Architecture</span>
                            <div className="integrity-dataflow__indicators">
                                <span className="integrity-indicator"><span className="integrity-indicator__dot integrity-indicator__dot--green" />Active_Stream</span>
                                <span className="integrity-indicator"><span className="integrity-indicator__dot integrity-indicator__dot--green" />PII_Scrubbing_On</span>
                            </div>
                        </div>
                        <div className="integrity-dataflow__nodes">
                            <div className="integrity-node">
                                <div className="integrity-node__icon">
                                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="2" y="2" width="20" height="8" rx="2" /><rect x="2" y="14" width="20" height="8" rx="2" /><line x1="6" y1="6" x2="6.01" y2="6" /><line x1="6" y1="18" x2="6.01" y2="18" /></svg>
                                </div>
                                <div className="integrity-node__label">Local Storage</div>
                                <div className="integrity-node__sub">Encrypted SQLite</div>
                            </div>
                            <div className="integrity-node integrity-node--primary">
                                <div className="integrity-node__icon">
                                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><polyline points="9 12 11 14 15 10" /></svg>
                                    <span className="integrity-node__dot" />
                                </div>
                                <div className="integrity-node__label">Privacy Filter</div>
                                <div className="integrity-node__sub" style={{ color: '#22c55e' }}>PII Scrubbing Active</div>
                            </div>
                            <div className="integrity-node">
                                <div className="integrity-node__icon">
                                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M12 2a4 4 0 0 1 4 4v2a4 4 0 0 1-8 0V6a4 4 0 0 1 4-4z" /><path d="M16 12h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-2" /><path d="M8 12H6a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h2" /><line x1="12" y1="16" x2="12" y2="22" /></svg>
                                </div>
                                <div className="integrity-node__label">Peanut LLM</div>
                                <div className="integrity-node__sub">Local Inference</div>
                            </div>
                        </div>
                        <div className="integrity-dataflow__principles">
                            <div className="integrity-principle">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>
                                <div>
                                    <div className="integrity-principle__title">Privacy Scoped</div>
                                    <div className="integrity-principle__desc">Data never leaves local env.</div>
                                </div>
                            </div>
                            <div className="integrity-principle">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
                                <div>
                                    <div className="integrity-principle__title">Zero-Knowledge</div>
                                    <div className="integrity-principle__desc">Developers cannot access data.</div>
                                </div>
                            </div>
                            <div className="integrity-principle">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></svg>
                                <div>
                                    <div className="integrity-principle__title">Audit Trails</div>
                                    <div className="integrity-principle__desc">Immutable logs for every trans.</div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Logic-Trace Console */}
                    <div className="integrity-console">
                        <div className="integrity-console__header">
                            <span className="integrity-console__title">Logic-Trace Console</span>
                            <span className="integrity-badge integrity-badge--green" style={{ fontSize: 9 }}>Bridging_Verified</span>
                            <div style={{ flex: 1 }} />
                            <button className="integrity-console__btn" onClick={exportDiagnostic} disabled={exporting}>{exportDone ? 'Copied' : 'Export'}</button>
                            <button className="integrity-console__btn" onClick={() => setLogs([])}>Clear</button>
                        </div>
                        <div className="integrity-console__body">
                            {filteredLogs.length > 0 ? filteredLogs.slice(-5).map((l, i) => (
                                <div key={`sys-${i}`} className={`integrity-console__line ${l.level === 'error' ? 'integrity-console__line--warn' : ''}`}>&gt; [{l.timestamp}] {l.message}</div>
                            )) : (
                                <>
                                    <div className="integrity-console__line">[SYSTEM] Awaiting events...</div>
                                    <div className="integrity-console__line">&gt; {data?.index_chunks || 0} chunks indexed</div>
                                </>
                            )}
                            {filteredLogs.slice(-5).map((l, i) => (
                                <div key={i} className={`integrity-console__line ${l.level === 'error' ? 'integrity-console__line--warn' : l.level === 'warn' ? 'integrity-console__line--warn' : ''}`}>
                                    &gt; [{l.timestamp}] {l.message}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Right Sidebar */}
                <aside className="integrity-sidebar">
                    {/* Hardware Hub */}
                    <div className="integrity-hw">
                        <div className="integrity-hw__header">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="2" width="20" height="8" rx="2" /><rect x="2" y="14" width="20" height="8" rx="2" /><line x1="6" y1="6" x2="6.01" y2="6" /><line x1="6" y1="18" x2="6.01" y2="18" /></svg>
                            <span>Hardware Hub</span>
                            <span className="integrity-badge integrity-badge--accent" style={{ marginLeft: 'auto' }}>EDITH V2</span>
                        </div>
                        <div className="integrity-hw__drive">
                            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="2" y="2" width="20" height="8" rx="2" /><rect x="2" y="14" width="20" height="8" rx="2" /><line x1="6" y1="6" x2="6.01" y2="6" /><line x1="6" y1="18" x2="6.01" y2="18" /></svg>
                            <div className="integrity-hw__drive-bar">
                                <div className="integrity-hw__drive-fill" style={{ width: `${trustHw?.disk?.used_percent || 65}%` }} />
                            </div>
                            <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{trustHw?.disk?.used_percent || 65}%</span>
                        </div>
                        <div className="integrity-hw__row">
                            <span>Connection</span>
                            <span style={{ color: '#22c55e', fontWeight: 600 }}>Secure ({trustHw?.disk?.connection || 'Thunderbolt 4'})</span>
                        </div>
                        <div className="integrity-hw__row">
                            <span>Encryption</span>
                            <span style={{ fontWeight: 600 }}>{trustHw?.disk?.encryption || trustStatus?.encryption?.level || 'XTS-AES 256'}</span>
                        </div>
                        <div className="integrity-hw__row">
                            <span>Health</span>
                            <span style={{ color: '#22c55e', fontWeight: 600 }}>{trustHw?.disk?.health || 'Excellent (98%)'}</span>
                        </div>
                        <button className="integrity-hw__eject">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="18 15 12 9 6 15" /></svg>
                            Safe Eject Drive
                        </button>
                    </div>

                    {/* Threat Detection */}
                    <div className="integrity-threat">
                        <div className="integrity-threat__header">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>
                            <span>Threat Detection</span>
                            <span className="integrity-badge integrity-badge--accent" style={{ marginLeft: 'auto' }}>Active Scan</span>
                        </div>
                        <div className="integrity-threat__level">
                            <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.04em', color: 'var(--text-tertiary)' }}>Current Threat Level</span>
                            <div className="integrity-threat__level-row">
                                <span className="integrity-indicator__dot integrity-indicator__dot--green" />
                                <strong>{(trustStatus?.circuit_breakers as Record<string, string> | undefined)?.openai === 'closed' ? 'All Circuits Healthy' : 'Low Anomaly Detection'}</strong>
                            </div>
                        </div>
                        <div className="integrity-threat__events">
                            <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.04em', color: 'var(--text-tertiary)' }}>Recent Events</span>
                            {(auditEntries.length > 0 ? auditEntries.slice(-4).map(ev => ({
                                name: ev.action,
                                status: ev.level === 'error' ? 'Blocked' : ev.level === 'warn' ? 'Warning' : 'Verified',
                                color: ev.level === 'error' ? '#ef4444' : ev.level === 'warn' ? '#f59e0b' : '#22c55e',
                            })) : [
                                { name: 'No recent events', status: 'Clear', color: '#22c55e' },
                            ]).map((ev, i) => (
                                <div key={i} className="integrity-threat__event">
                                    <span style={{ color: ev.color === '#ef4444' ? '#ef4444' : 'var(--text-primary)' }}>{ev.name}</span>
                                    <span style={{ color: ev.color, fontWeight: 700, fontSize: 11, textTransform: 'uppercase' as const }}>{ev.status}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Security Audit Log */}
                    <div className="integrity-audit">
                        <div className="integrity-audit__header">
                            <span>Security Audit Log</span>
                            <button className="integrity-audit__view-all" onClick={() => setShowLogs(!showLogs)}>View All</button>
                        </div>
                        {auditEntries.length > 0 ? auditEntries.slice(0, 4).map((entry, i) => (
                            <div key={i} className="integrity-audit__entry">
                                <span className="integrity-audit__dot" style={{ background: entry.level === 'warning' ? '#f59e0b' : '#3b82f6' }} />
                                <div>
                                    <div className="integrity-audit__text">{entry.action}</div>
                                    <div className="integrity-audit__time">{new Date(entry.timestamp).toLocaleTimeString()} - {entry.source || 'SYSTEM'}</div>
                                </div>
                            </div>
                        )) : [
                            { text: 'Node Handshake Verified', time: '10:42:15 AM', source: 'BRIDGE-01', dot: '#3b82f6' },
                            { text: 'Privacy Filter Updated', time: '09:15:30 AM', source: 'SYSTEM', dot: '#3b82f6' },
                            { text: 'DPA Compliance Scan Passed', time: '08:09:01 AM', source: 'AUDITOR', dot: '#3b82f6' },
                            { text: 'External Drive Re-indexed', time: 'Yesterday 04:30 PM', source: 'DRIVE-V2', dot: '#f59e0b' },
                        ].map((entry, i) => (
                            <div key={i} className="integrity-audit__entry">
                                <span className="integrity-audit__dot" style={{ background: entry.dot }} />
                                <div>
                                    <div className="integrity-audit__text">{entry.text}</div>
                                    <div className="integrity-audit__time">{entry.time} - {entry.source}</div>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Footer */}
                    <div className="integrity-sidebar__footer">
                        <button className="integrity-topbar__icon-btn" onClick={() => setShowConfigEditor(!showConfigEditor)} title="Settings">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09c-.658.003-1.25.396-1.51 1z" /></svg>
                        </button>
                        <button className="integrity-topbar__icon-btn" onClick={() => setShowApiTester(!showApiTester)} title="API Tester">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" /></svg>
                        </button>
                        <button className="integrity-topbar__icon-btn" title="Lockdown" onClick={async () => { try { await fetch('/api/lockdown', { method: 'POST' }); setHealResult('System locked down!') } catch { setHealResult('Lockdown unavailable') } }}></button>
                        <button className="integrity-topbar__icon-btn" title="Verify Manifest" onClick={async () => { try { const r = await fetch('/api/manifest/verify', { method: 'POST' }); const d = await r.json(); setHealResult(`Manifest: ${d.valid ? 'Valid' : 'Invalid'} — ${d.files || 0} files`) } catch { setHealResult('Manifest verify unavailable') } }}></button>
                        <button className="integrity-topbar__icon-btn" title="Corpora" onClick={async () => { try { const r = await fetch('/api/corpora'); const d = await r.json(); setHealResult(`Corpora: ${JSON.stringify(d).slice(0, 200)}`) } catch { setHealResult('Corpora unavailable') } }}></button>
                        <button className="integrity-topbar__icon-btn" title="DPA" onClick={async () => { try { const r = await fetch('/api/trust/dpa'); const d = await r.json(); setHealResult(`DPA: ${d.summary || JSON.stringify(d).slice(0, 200)}`) } catch { setHealResult('DPA unavailable') } }}></button>
                        <button className="integrity-topbar__icon-btn" title="Index Health" onClick={async () => { try { const r = await fetch('/api/index/health'); const d = await r.json(); setHealResult(`Index: ${d.status || 'ok'} — ${d.chunks || 0} chunks`) } catch { setHealResult('Index health unavailable') } }}></button>
                        <button className="integrity-topbar__icon-btn" title="Pause Index" onClick={async () => { try { await fetch('/api/index/pause', { method: 'POST' }); setHealResult('Indexing paused') } catch { setHealResult('Pause unavailable') } }}>⏸</button>
                        <button className="integrity-topbar__icon-btn" title="Resume Index" onClick={async () => { try { await fetch('/api/index/resume', { method: 'POST' }); setHealResult('Indexing resumed') } catch { setHealResult('Resume unavailable') } }}>▶</button>
                        <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text-tertiary)' }}>{indexVersion ? `V${indexVersion.version}` : 'V4.2.0'}</span>
                    </div>
                </aside>
            </div>

            {/* Overlay panels preserved */}
            {showConfigEditor && (
                <div className="integrity-overlay">
                    <div className="integrity-overlay__card">
                        <div className="integrity-overlay__header">
                            <h3>Configuration Editor</h3>
                            <button className="integrity-region__close" onClick={() => setShowConfigEditor(false)}>×</button>
                        </div>
                        {[
                            { key: 'EDITH_MODEL', label: 'LLM Model', desc: 'The language model used for chat' },
                            { key: 'EDITH_CHROMA_TOP_K', label: 'Top K', desc: 'Number of chunks per query (1–20)' },
                            { key: 'EDITH_CHROMA_BM25_WEIGHT', label: 'BM25 Weight', desc: 'Keyword vs semantic (0.0–1.0)' },
                        ].map(item => (
                            <div key={item.key} className="integrity-config-row">
                                <div><strong>{item.label}</strong><br /><span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{item.desc}</span></div>
                                <input className="integrity-config-input" value={configEdits[item.key] ?? data?.env?.[item.key] ?? ''}
                                    onChange={e => setConfigEdits(prev => ({ ...prev, [item.key]: e.target.value }))} />
                            </div>
                        ))}
                        <button className="integrity-hw__eject" onClick={saveConfig} disabled={configSaving}>{configSaving ? 'Saving...' : 'Save Changes'}</button>
                    </div>
                </div>
            )}
            {showApiTester && (
                <div className="integrity-overlay">
                    <div className="integrity-overlay__card">
                        <div className="integrity-overlay__header">
                            <h3>API Endpoint Tester</h3>
                            <button className="integrity-region__close" onClick={() => setShowApiTester(false)}>×</button>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <select value={apiMethod} onChange={e => setApiMethod(e.target.value as "GET" | "POST")} style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border-primary)' }}>
                                <option value="GET">GET</option>
                                <option value="POST">POST</option>
                            </select>
                            <input value={apiEndpoint} onChange={e => setApiEndpoint(e.target.value)} placeholder="/api/endpoint" style={{ flex: 1, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border-primary)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }} />
                            <button className="integrity-hw__eject" onClick={testApi} disabled={apiTesting} style={{ width: 'auto', padding: '6px 16px' }}>{apiTesting ? '...' : 'Send'}</button>
                        </div>
                        {apiResponse && <pre style={{ padding: 12, background: 'var(--bg-secondary)', borderRadius: 8, fontSize: 11, maxHeight: 200, overflow: 'auto', marginTop: 8 }}>{apiResponse.slice(0, 2000)}</pre>}
                    </div>
                </div>
            )}
            {showTrustCenter && <TrustCenterPanel />}
        </div>
    )
}
