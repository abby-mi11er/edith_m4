/**
 * E.D.I.T.H. Resilience UI Components
 * =====================================
 * §2: EventBus → Toast notifications via WebSocket
 * §3: Inline Connector Status icons
 * §4: Resilience Dashboard Overlay (floating widget)
 * §7: Model Cost Display
 * §10: One-Click Export Buttons after chat answers
 */

import { useState, useEffect, useCallback, useRef } from 'react'

/* ═══════════════════════════════════════════════════════════════════
 * §2: EventBus → Toast Notifications via WebSocket
 * ═══════════════════════════════════════════════════════════════════ */

export function EventBusToasts() {
    const wsRef = useRef<WebSocket | null>(null)
    const [connected, setConnected] = useState(false)

    useEffect(() => {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
        const url = `${protocol}//${window.location.host}/ws/dashboard`

        function connect() {
            const ws = new WebSocket(url)
            wsRef.current = ws

            ws.onopen = () => {
                setConnected(true)
                // Send periodic pings to keep alive
                const ping = setInterval(() => {
                    if (ws.readyState === WebSocket.OPEN) ws.send('ping')
                }, 30000)
                ws.addEventListener('close', () => clearInterval(ping))
            }

            ws.onmessage = (evt) => {
                try {
                    const data = JSON.parse(evt.data)
                    if (data.type === 'pong') return

                    // Map EventBus events to toasts
                    const eventMap: Record<string, { type: string; icon: string }> = {
                        'training.pair_logged': { type: 'success', icon: '[train]' },
                        'training.started': { type: 'info', icon: '[train]' },
                        'sniper.weakness': { type: 'warning', icon: '[sniper]' },
                        'sniper.complete': { type: 'success', icon: '[done]' },
                        'index.started': { type: 'info', icon: '[index]' },
                        'index.complete': { type: 'success', icon: '[index]' },
                        'export.complete': { type: 'success', icon: '[export]' },
                        'circuit.open': { type: 'error', icon: '[circuit]' },
                        'circuit.closed': { type: 'success', icon: '[circuit]' },
                        'cache.hit': { type: 'info', icon: '[cache]' },
                        'doctor.alert': { type: 'warning', icon: '[doctor]' },
                    }

                    const event = data.event || ''
                    const mapped = eventMap[event]
                    if (mapped) {
                        const message = `${mapped.icon} ${event}: ${data.data?.detail || data.data?.message || 'event fired'}`
                        window.dispatchEvent(new CustomEvent('edith-toast', {
                            detail: { type: mapped.type, message }
                        }))
                    }
                } catch { /* ignore parse errors */ }
            }

            ws.onclose = () => {
                setConnected(false)
                // Auto-reconnect after 5s
                setTimeout(connect, 5000)
            }

            ws.onerror = () => ws.close()
        }

        connect()
        return () => {
            wsRef.current?.close()
        }
    }, [])

    // Invisible component — just maintains the WebSocket connection
    return null
}


/* ═══════════════════════════════════════════════════════════════════
 * §3: Inline Connector Status Icons
 * ═══════════════════════════════════════════════════════════════════ */

interface ConnectorInfo {
    name: string
    status: 'active' | 'no_key' | 'open' | 'half_open' | 'closed'
    icon: string
}

export function ConnectorStatus() {
    const [connectors, setConnectors] = useState<ConnectorInfo[]>([])

    useEffect(() => {
        async function fetchStatus() {
            try {
                // Get circuit breaker status
                const res = await fetch('/api/resilience/breakers')
                const data = await res.json()
                const breakers = data.breakers || []

                // Map known connectors
                const known = [
                    { name: 'Anthropic', icon: 'An', key: 'anthropic' },
                    { name: 'Perplexity', icon: 'Px', key: 'perplexity' },
                    { name: 'Consensus', icon: 'Cs', key: 'consensus' },
                    { name: 'Zotero', icon: 'Zo', key: 'zotero' },
                    { name: 'Mendeley', icon: 'Md', key: 'mendeley' },
                    { name: 'Overleaf', icon: 'Ol', key: 'overleaf' },
                    { name: 'MathPix', icon: 'Mp', key: 'mathpix' },
                    { name: 'OpenAlex', icon: 'Oa', key: 'openalex' },
                ]

                const status: ConnectorInfo[] = known.map(k => {
                    const breaker = breakers.find((b: any) => b.name === k.key)
                    if (breaker) {
                        return { name: k.name, status: breaker.state, icon: k.icon }
                    }
                    return { name: k.name, status: 'closed' as const, icon: k.icon }
                })

                setConnectors(status)
            } catch {
                // API unavailable
            }
        }

        fetchStatus()
        const iv = setInterval(fetchStatus, 30000)
        return () => clearInterval(iv)
    }, [])

    if (connectors.length === 0) return null

    const statusDot = (s: string) => {
        switch (s) {
            case 'open': return '•'
            case 'half_open': return '◦'
            case 'no_key': return '-'
            default: return '•'
        }
    }

    return (
        <div className="connector-status" title="Connector Status">
            {connectors.map(c => (
                <span key={c.name} className="connector-status__item" title={`${c.name}: ${c.status}`}>
                    <span className="connector-status__dot">{statusDot(c.status)}</span>
                    <span className="connector-status__icon">{c.icon}</span>
                </span>
            ))}
        </div>
    )
}


/* ═══════════════════════════════════════════════════════════════════
 * §4: Resilience Dashboard Overlay (floating widget)
 * ═══════════════════════════════════════════════════════════════════ */

interface ResilienceData {
    cache: { hit_rate: number; size: number; hits: number; misses: number }
    active_requests: number
    ws_clients: number
    circuit_breakers: Array<{ name: string; state: string; failures_in_window: number }>
    llm_timeout_s: number
}

export function ResilienceOverlay() {
    const [visible, setVisible] = useState(false)
    const [data, setData] = useState<ResilienceData | null>(null)

    // Toggle with ⌘⇧R
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === 'r') {
                e.preventDefault()
                setVisible(v => !v)
            }
        }
        window.addEventListener('keydown', handler)
        return () => window.removeEventListener('keydown', handler)
    }, [])

    // Fetch data when visible
    useEffect(() => {
        if (!visible) return
        let cancelled = false

        async function poll() {
            try {
                const res = await fetch('/api/resilience/status')
                const d = await res.json()
                if (!cancelled) setData(d)
            } catch { /* unavailable */ }
        }

        poll()
        const iv = setInterval(poll, 10000)
        return () => { cancelled = true; clearInterval(iv) }
    }, [visible])

    if (!visible) return null

    const hitRate = data?.cache ? Math.round(data.cache.hit_rate * 100) : 0
    const openBreakers = data?.circuit_breakers?.filter(b => b.state === 'open').length || 0

    return (
        <div className="resilience-overlay" role="complementary" aria-label="Resilience Status">
            <div className="resilience-overlay__header">
                <span>Resilience</span>
                <button className="resilience-overlay__close" onClick={() => setVisible(false)}>×</button>
            </div>
            <div className="resilience-overlay__grid">
                <div className="resilience-overlay__stat">
                    <span className="resilience-overlay__val">{hitRate}%</span>
                    <span className="resilience-overlay__label">Cache Hit</span>
                </div>
                <div className="resilience-overlay__stat">
                    <span className="resilience-overlay__val">{data?.cache?.size || 0}</span>
                    <span className="resilience-overlay__label">Cached</span>
                </div>
                <div className="resilience-overlay__stat">
                    <span className="resilience-overlay__val">{data?.active_requests || 0}</span>
                    <span className="resilience-overlay__label">In-Flight</span>
                </div>
                <div className="resilience-overlay__stat">
                    <span className={`resilience-overlay__val ${openBreakers > 0 ? 'resilience-overlay__val--warn' : ''}`}>
                        {openBreakers}
                    </span>
                    <span className="resilience-overlay__label">Faults</span>
                </div>
            </div>
            {data?.circuit_breakers && data.circuit_breakers.length > 0 && (
                <div className="resilience-overlay__breakers">
                    {data.circuit_breakers.map(b => (
                        <div key={b.name} className={`resilience-overlay__breaker resilience-overlay__breaker--${b.state}`}>
                            <span>{b.state === 'open' ? '•' : b.state === 'half_open' ? '◦' : '•'}</span>
                            <span>{b.name}</span>
                        </div>
                    ))}
                </div>
            )}
            <div className="resilience-overlay__footer">
                Timeout: {data?.llm_timeout_s || 30}s · WS: {data?.ws_clients || 0} · ⌘⇧R to toggle
            </div>
        </div>
    )
}


/* ═══════════════════════════════════════════════════════════════════
 * §7: Model Cost Dashboard
 * ═══════════════════════════════════════════════════════════════════ */

interface SessionCosts {
    total_input_tokens: number
    total_output_tokens: number
    total_cost_usd: number
    request_count: number
    by_model: Record<string, { calls: number; cost_usd: number }>
}

export function CostDisplay() {
    const [costs, setCosts] = useState<SessionCosts | null>(null)
    const [expanded, setExpanded] = useState(false)

    useEffect(() => {
        async function fetchCosts() {
            try {
                const res = await fetch('/api/session-costs')
                const data = await res.json()
                setCosts(data)
            } catch { /* unavailable */ }
        }
        fetchCosts()
        const iv = setInterval(fetchCosts, 10000)
        return () => clearInterval(iv)
    }, [])

    if (!costs || costs.request_count === 0) return null

    const costLevel = costs.total_cost_usd >= 2.0 ? 'high' : costs.total_cost_usd >= 0.50 ? 'medium' : 'normal'
    const badgeStyle = costLevel === 'high' ? { background: 'rgba(239,68,68,0.15)', color: '#dc2626', borderColor: '#fca5a5' }
        : costLevel === 'medium' ? { background: 'rgba(245,158,11,0.1)', color: '#d97706', borderColor: '#fcd34d' }
            : {}

    return (
        <div className="cost-display" onClick={() => setExpanded(e => !e)} title="Session costs (click to expand)">
            <span className="cost-display__badge" style={badgeStyle}>
                ${costs.total_cost_usd.toFixed(4)} · {costs.request_count} calls
            </span>
            {expanded && costs.by_model && (
                <div className="cost-display__detail">
                    {costLevel !== 'normal' && (
                        <div style={{ fontSize: 10, padding: '4px 8px', marginBottom: 6, borderRadius: 4, background: costLevel === 'high' ? 'rgba(239,68,68,0.08)' : 'rgba(245,158,11,0.08)', color: costLevel === 'high' ? '#b91c1c' : '#92400e' }}>
                            {costLevel === 'high' ? 'High session spend -- consider using lighter models' : 'Session costs rising -- monitor usage'}
                        </div>
                    )}
                    {Object.entries(costs.by_model).map(([model, info]) => (
                        <div key={model} className="cost-display__model">
                            <span>{model.split('/').pop()}</span>
                            <span>${(info as any).cost_usd?.toFixed(4)} ({(info as any).calls} calls)</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}


/* ═══════════════════════════════════════════════════════════════════
 * §10: One-Click Export Buttons
 * ═══════════════════════════════════════════════════════════════════ */

interface ExportButtonsProps {
    content: string
    title?: string
    sources?: string[]
}

export function ExportButtons({ content, title = 'Export', sources = [] }: ExportButtonsProps) {
    const toast = (type: string, message: string) =>
        window.dispatchEvent(new CustomEvent('edith-toast', { detail: { type, message } }))

    const handleExport = useCallback(async (format: string) => {
        try {
            const endpoint = `/api/export/${format}`
            const body = format === 'ris'
                ? JSON.stringify({ sources })
                : JSON.stringify({ content, title })

            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body,
            })

            if (res.ok) {
                // Try to trigger download if blob
                const blob = await res.blob()
                if (blob.size > 0) {
                    const url = URL.createObjectURL(blob)
                    const a = document.createElement('a')
                    a.href = url
                    a.download = `${title}.${format === 'word' ? 'docx' : format}`
                    a.click()
                    URL.revokeObjectURL(url)
                }
                toast('success', `Exported as ${format.toUpperCase()}`)
            } else {
                toast('error', `Export failed: ${res.statusText}`)
            }
        } catch {
            toast('error', `Export failed`)
        }
    }, [content, title, sources])

    if (!content) return null

    return (
        <div className="export-buttons" role="group" aria-label="Export options">
            <button className="export-buttons__btn" onClick={() => handleExport('latex')} title="Export as LaTeX">
                LaTeX
            </button>
            <button className="export-buttons__btn" onClick={() => handleExport('word')} title="Export as Word">
                Word
            </button>
            <button className="export-buttons__btn" onClick={() => handleExport('ris')} title="Export bibliography">
                RIS
            </button>
            <button className="export-buttons__btn export-buttons__btn--copy" onClick={() => {
                navigator.clipboard.writeText(content)
                toast('success', 'Copied to clipboard')
            }} title="Copy to clipboard">
                Copy
            </button>
        </div>
    )
}
