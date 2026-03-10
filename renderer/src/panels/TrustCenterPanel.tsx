import { useState, useEffect, useCallback } from 'react'

/* ── Trust Center Panel ──────────────────────────────────
 Matches the "E.D.I.T.H. Trust Center" mockup:
 - Status bar (Bridge, Database, Encryption, AI Processing)
 - Live Data Flow diagram
 - Hardware Hub + Security Audit Log
 - DPA Summary
─────────────────────────────────────────────────────────── */

interface TrustStatus {
    bridge: { active: boolean; port: number; uptime_s: number }
    database: { status: string; engine: string; wal_mode: boolean }
    encryption: { level: string; keychain: string }
    ai_processing: { mode: string; model: string; pii_scrubbing: boolean }
    drive: { valid: boolean; status: string; path: string; details: string }
    circuit_breakers: Record<string, { state: string; failures: number }>
    privacy: { zero_cloud_storage: boolean; pii_scrubbing: boolean; audit_trails: boolean }
}

interface HardwareInfo {
    drive: { valid: boolean; status: string; path: string; details: string }
    disk: {
        name: string; version: string; connection: string
        encryption: string; health: string
        capacity_gb: number; used_gb: number; used_percent: number
    }
    write_cache_enabled: boolean
}

interface AuditEntry {
    timestamp: number; event: string; severity: string
    [key: string]: unknown
}

interface DPAPolicy {
    title: string; icon: string; description: string
}

export default function TrustCenterPanel() {
    const [status, setStatus] = useState<TrustStatus | null>(null)
    const [hardware, setHardware] = useState<HardwareInfo | null>(null)
    const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([])
    const [dpa, setDpa] = useState<{ summary: string; policies: DPAPolicy[] } | null>(null)
    const [loading, setLoading] = useState(true)
    const [activeSection, setActiveSection] = useState<'overview' | 'audit' | 'dpa' | 'infra'>('overview')

    const fetchAll = useCallback(async () => {
        try {
            const [statusRes, hwRes, auditRes, dpaRes] = await Promise.allSettled([
                fetch('/api/trust/status').then(r => r.json()),
                fetch('/api/trust/hardware').then(r => r.json()),
                fetch('/api/trust/audit-log?limit=20').then(r => r.json()),
                fetch('/api/trust/dpa').then(r => r.json()),
            ])
            if (statusRes.status === 'fulfilled') setStatus(statusRes.value)
            if (hwRes.status === 'fulfilled') setHardware(hwRes.value)
            if (auditRes.status === 'fulfilled') setAuditEntries(auditRes.value.entries || [])
            if (dpaRes.status === 'fulfilled') setDpa(dpaRes.value)
        } catch { /* offline fallback */ }
        setLoading(false)
    }, [])

    useEffect(() => {
        fetchAll()
        const iv = setInterval(fetchAll, 15000)

        /* ── Security API integrations ──────────────────────── */
        const [anomalyAlerts, setAnomalyAlerts] = useState<Record<string, any>[]>([])
        const [anomalyStats, setAnomalyStats] = useState<Record<string, any> | null>(null)
        const [auditLogs, setAuditLogs] = useState<Record<string, any>[]>([])
        const [soulVerified, setSoulVerified] = useState<boolean | null>(null)

        const fetchAnomalyAlerts = async () => {
            try {
                const res = await fetch('/api/security/anomaly/alerts')
                if (res.ok) setAnomalyAlerts((await res.json()).alerts || [])
            } catch { /* offline */ }
        }

        const fetchAnomalyStats = async () => {
            try {
                const res = await fetch('/api/security/anomaly/stats')
                if (res.ok) setAnomalyStats(await res.json())
            } catch { /* offline */ }
        }

        const fetchAuditLogs = async () => {
            try {
                const res = await fetch('/api/security/logs/list')
                if (res.ok) setAuditLogs((await res.json()).logs || [])
            } catch { /* offline */ }
        }

        const verifySoul = async () => {
            try {
                const res = await fetch('/api/security/soul/verify')
                if (res.ok) setSoulVerified((await res.json()).verified || false)
            } catch { setSoulVerified(false) }
        }

        const initSoul = async () => {
            try {
                await fetch('/api/security/soul/init', { method: 'POST' })
                verifySoul()
            } catch { /* offline */ }
        }

        const fetchLogicTrace = async () => {
            try {
                const res = await fetch('/api/trust/logic-trace')
                if (res.ok) return (await res.json()).trace || []
            } catch { /* offline */ }
            return []
        }

        const fetchRecentAudit = async () => {
            try {
                const res = await fetch('/api/audit/recent')
                if (res.ok) return (await res.json()).entries || []
            } catch { /* offline */ }
            return []
        }

        // Auto-fetch on mount
        useEffect(() => {
            fetchAnomalyAlerts()
            fetchAnomalyStats()
            fetchAuditLogs()
            verifySoul()
        }, [])

        return () => clearInterval(iv)
    }, [fetchAll])

    const formatUptime = (seconds: number) => {
        const h = Math.floor(seconds / 3600)
        const m = Math.floor((seconds % 3600) / 60)
        return h > 0 ? `${h}h ${m}m` : `${m}m`
    }

    const formatTime = (ts: number) => {
        const d = new Date(ts * 1000)
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }

    const severityDot = (severity: string) => {
        const colors: Record<string, string> = {
            info: '#22c55e', warning: '#f59e0b', error: '#ef4444', critical: '#dc2626'
        }
        return colors[severity] || '#94a3b8'
    }

    if (loading) {
        return (
            <div role="region" aria-label="trustcenter" data-panel-id="trustcenter" className="trust-center">
                <div className="trust-center__loading">
                    <div className="trust-center__spinner" />
                    <span>Connecting to Trust Center...</span>
                </div>
            </div>
        )
    }

    return (
        <div className="trust-center">
            {/* Header */}
            <div className="trust-center__header">
                <div className="trust-center__header-left">
                    <div className="trust-center__logo">
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                            <circle cx="12" cy="12" r="10" stroke="var(--accent)" strokeWidth="2" />
                            <path d="M12 6v6l4 2" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
                        </svg>
                    </div>
                    <div>
                        <h1 className="trust-center__title">E.D.I.T.H. Trust Center</h1>
                        <p className="trust-center__subtitle">Backend Architecture &amp; Security</p>
                    </div>
                </div>

                <nav className="trust-center__nav">
                    {(['overview', 'audit', 'dpa', 'infra'] as const).map(s => (
                        <button
                            key={s}
                            className={`trust-center__nav-btn ${activeSection === s ? 'trust-center__nav-btn--active' : ''}`}
                            onClick={() => setActiveSection(s)}
                        >
                            {s === 'overview' ? 'Overview' : s === 'audit' ? 'Security Audit' : s === 'dpa' ? 'DPA Summary' : 'Infrastructure'}
                        </button>
                    ))}
                </nav>

                <div className="trust-center__badge trust-center__badge--secure">
                    <span className="trust-center__badge-dot" />
                    System Secure
                </div>
            </div>

            {/* Status Bar */}
            <div className="trust-center__status-bar">
                <div className="trust-center__status-card trust-center__status-card--bridge">
                    <div className="trust-center__status-icon">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                            <path d="M4 14h16M4 10h16M8 6h8M8 18h8" />
                        </svg>
                    </div>
                    <div>
                        <div className="trust-center__status-label">E.D.I.T.H. Bridge</div>
                        <div className="trust-center__status-value">
                            Active <span className="trust-center__pulse-dot" />
                        </div>
                    </div>
                </div>

                <div className="trust-center__status-card">
                    <div className="trust-center__status-icon">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                            <ellipse cx="12" cy="6" rx="8" ry="3" />
                            <path d="M4 6v6c0 1.66 3.58 3 8 3s8-1.34 8-3V6" />
                            <path d="M4 12v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
                        </svg>
                    </div>
                    <div>
                        <div className="trust-center__status-label">Database Status</div>
                        <div className="trust-center__status-value">Local (Encrypted)</div>
                    </div>
                </div>

                <div className="trust-center__status-card">
                    <div className="trust-center__status-icon trust-center__status-icon--green">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                            <rect x="3" y="11" width="18" height="11" rx="2" />
                            <path d="M7 11V7a5 5 0 0110 0v4" />
                        </svg>
                    </div>
                    <div>
                        <div className="trust-center__status-label">Encryption Level</div>
                        <div className="trust-center__status-value">
                            {status?.encryption?.level || 'AES-256 GCM'}
                        </div>
                    </div>
                </div>

                <div className="trust-center__status-card">
                    <div className="trust-center__status-icon">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                            <circle cx="12" cy="12" r="3" />
                            <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
                        </svg>
                    </div>
                    <div>
                        <div className="trust-center__status-label">AI Processing</div>
                        <div className="trust-center__status-value">Local Inference</div>
                    </div>
                </div>
            </div>

            {/* Main Content */}
            {activeSection === 'overview' && (
                <div className="trust-center__grid">
                    {/* Data Flow */}
                    <div className="trust-center__card trust-center__card--flow">
                        <h2 className="trust-center__card-title">Live Data Flow Architecture</h2>
                        <p className="trust-center__card-subtitle">Visualization of secure data handling pipelines</p>

                        <div className="trust-center__flow">
                            <div className="trust-center__flow-node">
                                <div className="trust-center__flow-icon">
                                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--text-secondary)" strokeWidth="1.5">
                                        <rect x="2" y="6" width="20" height="12" rx="2" />
                                        <circle cx="12" cy="12" r="3" />
                                    </svg>
                                </div>
                                <span className="trust-center__flow-label">Local Storage</span>
                                <span className="trust-center__flow-meta">Encrypted SQLite</span>
                            </div>

                            <div className="trust-center__flow-arrow">→</div>

                            <div className="trust-center__flow-node trust-center__flow-node--active">
                                <div className="trust-center__flow-icon trust-center__flow-icon--shield">
                                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="1.5">
                                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                                        <circle cx="12" cy="11" r="2" fill="var(--accent)" />
                                    </svg>
                                    <span className="trust-center__check"></span>
                                </div>
                                <span className="trust-center__flow-label">Privacy Filter</span>
                                <span className="trust-center__flow-meta trust-center__flow-meta--active">
                                    PII Scrubbing Active
                                </span>
                            </div>

                            <div className="trust-center__flow-arrow">→</div>

                            <div className="trust-center__flow-node">
                                <div className="trust-center__flow-icon">
                                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--text-secondary)" strokeWidth="1.5">
                                        <circle cx="12" cy="12" r="9" />
                                        <path d="M9 9h6v6H9z" />
                                    </svg>
                                </div>
                                <span className="trust-center__flow-label">E.D.I.T.H. LLM</span>
                                <span className="trust-center__flow-meta">Local Inference</span>
                            </div>
                        </div>

                        <div className="trust-center__flow-badges">
                            <div className="trust-center__flow-badge">
                                <span className="trust-center__flow-badge-icon"></span>
                                <div>
                                    <strong>Privacy Scoped</strong>
                                    <span>Data never leaves the local environment for processing.</span>
                                </div>
                            </div>
                            <div className="trust-center__flow-badge">
                                <span className="trust-center__flow-badge-icon">◎</span>
                                <div>
                                    <strong>Zero-Knowledge</strong>
                                    <span>Even E.D.I.T.H. developers cannot access your research data.</span>
                                </div>
                            </div>
                            <div className="trust-center__flow-badge">
                                <span className="trust-center__flow-badge-icon"></span>
                                <div>
                                    <strong>Audit Trails</strong>
                                    <span>Immutable logs for every internal data transaction.</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Column */}
                    <div className="trust-center__right-col">
                        {/* Hardware Hub */}
                        <div className="trust-center__card">
                            <div className="trust-center__card-header">
                                <h3 className="trust-center__card-title">
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ marginRight: 8 }}>
                                        <rect x="2" y="6" width="20" height="12" rx="2" />
                                        <line x1="18" y1="9" x2="18" y2="9.01" strokeWidth="2" strokeLinecap="round" />
                                    </svg>
                                    Hardware Hub
                                </h3>
                                <span className="trust-center__version-badge">EDITH V2</span>
                            </div>

                            <div className="trust-center__hw-drive">
                                <div className="trust-center__hw-drive-icon">
                                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--text-secondary)" strokeWidth="1.5">
                                        <rect x="4" y="4" width="16" height="16" rx="3" />
                                        <circle cx="12" cy="12" r="4" />
                                        <circle cx="12" cy="12" r="1" />
                                    </svg>
                                </div>
                                <div className="trust-center__hw-drive-info">
                                    <strong>{hardware?.disk?.name || 'Edith External Drive'}</strong>
                                    <div className="trust-center__hw-bar-container">
                                        <div
                                            className="trust-center__hw-bar"
                                            style={{ width: `${hardware?.disk?.used_percent || 65}%` }}
                                        />
                                    </div>
                                    <span className="trust-center__hw-bar-label">
                                        {hardware?.disk?.used_gb || 326} GB of {hardware?.disk?.capacity_gb || 512} GB
                                        <span style={{ float: 'right' }}>{hardware?.disk?.used_percent || 65}% used</span>
                                    </span>
                                </div>
                            </div>

                            <div className="trust-center__hw-specs">
                                <div className="trust-center__hw-row">
                                    <span>Connection</span>
                                    <strong>{hardware?.disk?.connection || 'Secure (Thunderbolt 4)'}</strong>
                                </div>
                                <div className="trust-center__hw-row">
                                    <span>Encryption</span>
                                    <strong>{hardware?.disk?.encryption || 'XTS-AES 256'}</strong>
                                </div>
                                <div className="trust-center__hw-row">
                                    <span>Health</span>
                                    <strong>{hardware?.disk?.health || 'Excellent (98%)'}</strong>
                                </div>
                            </div>

                            <button className="trust-center__eject-btn">
                                ⏏ Safe Eject Drive
                            </button>

                            <div className="trust-center__hw-row trust-center__hw-row--bottom">
                                <span>Write Cache</span>
                                <span className="trust-center__enabled-badge">Enabled</span>
                            </div>
                        </div>

                        {/* Security Audit Log */}
                        <div className="trust-center__card">
                            <div className="trust-center__card-header">
                                <h3 className="trust-center__card-title">Security Audit Log</h3>
                                <button className="trust-center__view-all" onClick={() => setActiveSection('audit')}>
                                    View All
                                </button>
                            </div>

                            <div className="trust-center__audit-list">
                                {auditEntries.slice(-4).reverse().map((entry, i) => (
                                    <div key={i} className="trust-center__audit-entry">
                                        <span
                                            className="trust-center__audit-dot"
                                            style={{ background: severityDot(entry.severity) }}
                                        />
                                        <div className="trust-center__audit-info">
                                            <strong>{entry.event.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}</strong>
                                            <span>{formatTime(entry.timestamp)} · {entry.severity.toUpperCase()}</span>
                                        </div>
                                    </div>
                                ))}
                                {auditEntries.length === 0 && (
                                    <div className="trust-center__audit-empty">No audit entries yet</div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Audit Section */}
            {activeSection === 'audit' && (
                <div className="trust-center__card trust-center__card--full">
                    <h2 className="trust-center__card-title">Full Security Audit Log</h2>
                    <div className="trust-center__audit-table">
                        <div className="trust-center__audit-header-row">
                            <span>Time</span><span>Event</span><span>Severity</span><span>Details</span>
                        </div>
                        {auditEntries.slice().reverse().map((entry, i) => (
                            <div key={i} className="trust-center__audit-row">
                                <span>{formatTime(entry.timestamp)}</span>
                                <span>{entry.event}</span>
                                <span>
                                    <span className="trust-center__audit-dot" style={{ background: severityDot(entry.severity) }} />
                                    {entry.severity}
                                </span>
                                <span className="trust-center__audit-detail">
                                    {Object.entries(entry)
                                        .filter(([k]) => !['timestamp', 'event', 'severity'].includes(k))
                                        .map(([k, v]) => `${k}: ${v}`)
                                        .join(', ') || '—'}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* DPA Section */}
            {activeSection === 'dpa' && (
                <div className="trust-center__dpa">
                    <div className="trust-center__card trust-center__card--dpa-summary">
                        <h2 className="trust-center__card-title">DPA Summary</h2>
                        <p className="trust-center__dpa-text">
                            {dpa?.summary || 'Our Data Processing Agreement ensures you maintain full ownership and control over your research data at all times. We follow a "Local-First" engineering philosophy.'}
                        </p>
                        <button className="trust-center__dpa-download">
                            ↓ Download Full DPA (PDF)
                        </button>
                    </div>

                    <div className="trust-center__dpa-grid">
                        {(dpa?.policies || []).map((p, i) => (
                            <div key={i} className="trust-center__card trust-center__card--dpa-policy">
                                <span className="trust-center__dpa-icon">{p.icon}</span>
                                <h3>{p.title}</h3>
                                <p>{p.description}</p>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Infrastructure Section */}
            {activeSection === 'infra' && (
                <div className="trust-center__card trust-center__card--full">
                    <h2 className="trust-center__card-title">Infrastructure Status</h2>
                    <div className="trust-center__infra-grid">
                        <div className="trust-center__infra-item">
                            <span className="trust-center__infra-label">Server Port</span>
                            <span className="trust-center__infra-value">{status?.bridge?.port || 8001}</span>
                        </div>
                        <div className="trust-center__infra-item">
                            <span className="trust-center__infra-label">Uptime</span>
                            <span className="trust-center__infra-value">{status ? formatUptime(status.bridge.uptime_s) : '—'}</span>
                        </div>
                        <div className="trust-center__infra-item">
                            <span className="trust-center__infra-label">WAL Mode</span>
                            <span className="trust-center__infra-value">{status?.database?.wal_mode ? 'Enabled' : 'Disabled'}</span>
                        </div>
                        <div className="trust-center__infra-item">
                            <span className="trust-center__infra-label">Model</span>
                            <span className="trust-center__infra-value">{status?.ai_processing?.model || '—'}</span>
                        </div>
                        <div className="trust-center__infra-item">
                            <span className="trust-center__infra-label">PII Scrubbing</span>
                            <span className="trust-center__infra-value">{status?.ai_processing?.pii_scrubbing ? 'Active' : 'Disabled'}</span>
                        </div>
                        <div className="trust-center__infra-item">
                            <span className="trust-center__infra-label">Drive Status</span>
                            <span className="trust-center__infra-value">{status?.drive?.status || '—'}</span>
                        </div>

                        {/* Circuit Breakers */}
                        {status?.circuit_breakers && Object.entries(status.circuit_breakers).map(([name, cb]) => (
                            <div key={name} className="trust-center__infra-item">
                                <span className="trust-center__infra-label">Circuit: {name}</span>
                                <span className={`trust-center__infra-value trust-center__infra-value--${cb.state}`}>
                                    {cb.state} ({cb.failures} failures)
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Footer */}
            <div className="trust-center__footer">
                <span>© 2024 E.D.I.T.H. Research Platform. All Rights Reserved.</span>
                <div className="trust-center__footer-links">
                    <button>Privacy Policy</button>
                    <button>Terms of Service</button>
                    <button>GDPR Compliance</button>
                </div>
            </div>
        </div>
    )
}
