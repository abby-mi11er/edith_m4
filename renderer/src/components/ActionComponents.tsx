/**
 * ActionButton — Button with built-in loading spinner and disabled state
 * 
 * Replaces all raw <ActionButton label="action(...)}>Run" variant="default" onClick={() => action(...)} /> patterns.
 * Shows a spinner while the request is in flight and disables to prevent double-clicks.
 */
import { useState, useCallback } from 'react'

interface ActionButtonProps {
    label: string
    onClick: () => Promise<any> | void
    className?: string
    variant?: 'cognitive' | 'oracle' | 'devops' | 'causal' | 'rhythm' | 'default'
    /** Show confirmation dialog before executing */
    confirm?: string
    /** Icon to show before label */
    icon?: string
    disabled?: boolean
    size?: 'sm' | 'md'
}

export function ActionButton({
    label, onClick, className, variant = 'default',
    confirm, icon, disabled, size = 'sm'
}: ActionButtonProps) {
    const [loading, setLoading] = useState(false)

    const handleClick = useCallback(async () => {
        if (loading || disabled) return
        if (confirm && !window.confirm(confirm)) return
        setLoading(true)
        try {
            await onClick()
        } finally {
            setLoading(false)
        }
    }, [onClick, loading, disabled, confirm])

    const cls = className || `lobe-action lobe-action--${variant}`

    return (
        <button
            className={cls}
            onClick={handleClick}
            disabled={loading || disabled}
            style={{
                opacity: loading ? 0.7 : 1,
                cursor: loading ? 'wait' : disabled ? 'not-allowed' : 'pointer',
                position: 'relative',
                fontSize: size === 'sm' ? 11 : 13,
            }}
        >
            {loading ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span className="action-spinner" style={{
                        width: 12, height: 12, border: '2px solid rgba(255,255,255,0.3)',
                        borderTopColor: '#fff', borderRadius: '50%',
                        display: 'inline-block',
                        animation: 'action-spin 0.6s linear infinite',
                    }} />
                    {label}
                </span>
            ) : (
                <span>{icon ? `${icon} ` : ''}{label}</span>
            )}
        </button>
    )
}

/**
 * ResultDisplay — Structured result renderer
 * 
 * Replaces raw JSON.stringify() output with formatted cards:
 * - Status badges (ok/error)
 * - Tables for arrays
 * - Key-value pairs for objects
 * - Falls back to formatted JSON for complex data
 */
interface ResultDisplayProps {
    data: any
    error?: string | null
    loading?: boolean
    endpoint?: string | null
    variant?: string
}

export function ResultDisplay({ data, error, loading, endpoint, variant = 'default' }: ResultDisplayProps) {
    if (loading) {
        return (
            <div className={`lobe-card lobe-card--${variant}`} style={{ padding: 16, textAlign: 'center' }}>
                <div className="action-spinner" style={{
                    width: 24, height: 24, border: '3px solid rgba(0,0,0,0.1)',
                    borderTopColor: 'var(--accent, #6366f1)', borderRadius: '50%',
                    margin: '0 auto', animation: 'action-spin 0.6s linear infinite'
                }} />
                <div style={{ marginTop: 8, fontSize: 11, opacity: 0.6 }}>
                    {endpoint ? `Calling ${endpoint.split('/').pop()}...` : 'Loading...'}
                </div>
            </div>
        )
    }

    if (error) {
        const isConfigError = /not (set|configured|available)|api.?key|NOTION|ANTHROPIC|OPENAI|missing.*(key|token|config)/i.test(error)
        const isConnectorError = /connector|integration|not connected/i.test(error)
        const isTimeoutError = /timeout|timed? out|deadline|ETIMEDOUT/i.test(error)
        const hint = isConfigError ? '→ Go to Settings → Connectors to add your API key'
            : isConnectorError ? '→ Check connector status in Method Lab → Connectors'
                : isTimeoutError ? '→ This operation requires AI processing. Try again — it may take 30–60s.'
                    : null
        return (
            <div className={`lobe-card lobe-card--${variant}`} style={{ padding: 12, borderLeft: '3px solid #ef4444' }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: '#ef4444', marginBottom: 4 }}>Error</div>
                <div style={{ fontSize: 11, opacity: 0.8 }}>{error}</div>
                {hint && (
                    <div style={{ fontSize: 11, marginTop: 8, padding: '6px 10px', borderRadius: 6, background: 'rgba(239,68,68,0.06)', color: '#b91c1c', lineHeight: 1.4 }}>
                        {hint}
                    </div>
                )}
            </div>
        )
    }

    if (data === null || data === undefined) return null

    // Status badge
    const status = data.status || data.state
    const statusColor = status === 'ok' || status === 'healthy' || status === 'alive'
        ? '#22c55e' : status === 'error' || status === 'failed' ? '#ef4444' : '#f59e0b'

    return (
        <div className={`lobe-card lobe-card--${variant}`}>
            <div className="lobe-card__title">
                <span className={`lobe-card__title-dot lobe-card__title-dot--${variant}`} />
                Result
                {status && (
                    <span style={{
                        marginLeft: 8, fontSize: 10, padding: '2px 8px',
                        borderRadius: 99, background: statusColor, color: '#fff',
                        fontWeight: 600, textTransform: 'uppercase'
                    }}>
                        {status}
                    </span>
                )}
            </div>

            {/* Capabilities list */}
            {data.capabilities && Array.isArray(data.capabilities) && (
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8 }}>
                    {data.capabilities.map((c: string, i: number) => (
                        <span key={i} style={{
                            fontSize: 10, padding: '2px 8px', borderRadius: 99,
                            background: 'rgba(99,102,241,0.1)', color: '#6366f1'
                        }}>{c.replace(/_/g, ' ')}</span>
                    ))}
                </div>
            )}

            {/* Simple message */}
            {data.message && typeof data.message === 'string' && (
                <div style={{ fontSize: 12, marginTop: 8, opacity: 0.8 }}>{data.message}</div>
            )}

            {/* Array results as compact list */}
            {data.results && Array.isArray(data.results) && (
                <ul style={{ margin: '8px 0 0', padding: '0 0 0 16px', fontSize: 11 }}>
                    {data.results.slice(0, 10).map((r: any, i: number) => (
                        <li key={i} style={{ marginBottom: 4 }}>
                            {typeof r === 'string' ? r : r.title || r.name || JSON.stringify(r).slice(0, 80)}
                        </li>
                    ))}
                    {data.results.length > 10 && <li style={{ opacity: 0.5 }}>+ {data.results.length - 10} more</li>}
                </ul>
            )}

            {/* Fallback: formatted JSON for everything else */}
            {!data.message && !data.results && !data.capabilities && (
                <div className="lobe-log" style={{ marginTop: 8 }}>
                    <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 10 }}>
                        {JSON.stringify(data, null, 2)}
                    </pre>
                </div>
            )}
        </div>
    )
}

/**
 * EmptyState — Shown when a panel has no content yet
 */
interface EmptyStateProps {
    icon?: string
    title: string
    description: string
    actionLabel?: string
    onAction?: () => void
}

export function EmptyState({ icon = '', title, description, actionLabel, onAction }: EmptyStateProps) {
    return (
        <div className="empty-state" style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', padding: '48px 24px', textAlign: 'center',
            animation: 'emptyBounce 0.5s cubic-bezier(0.32, 0.72, 0, 1)',
        }}>
            <div style={{ fontSize: 48, marginBottom: 12, opacity: 0.5 }}>{icon}</div>
            <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6, color: 'var(--text-primary, #1a1a1a)' }}>{title}</div>
            <div style={{ fontSize: 12, maxWidth: 340, lineHeight: 1.6, marginBottom: 16, color: 'var(--text-secondary, #666)' }}>{description}</div>
            {actionLabel && onAction && (
                <button onClick={onAction} className="btn-primary" style={{ fontSize: 12, padding: '8px 20px' }}>
                    {actionLabel}
                </button>
            )}
        </div>
    )
}
