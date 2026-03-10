/**
 * EmptyState — Reusable component for empty panels
 * Shows a clean message + optional action button when a panel has no data.
 */

interface EmptyStateProps {
    icon?: string       // Single character or short text icon
    title: string
    description: string
    actionLabel?: string
    onAction?: () => void
}

export default function EmptyState({ icon, title, description, actionLabel, onAction }: EmptyStateProps) {
    return (
        <div style={{
            display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center',
            padding: '60px 32px', textAlign: 'center',
            minHeight: 300,
        }}>
            {icon && (
                <div style={{
                    width: 56, height: 56, borderRadius: 16,
                    background: 'rgba(0,71,255,0.04)',
                    border: '1px solid rgba(0,71,255,0.08)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 22, color: '#0047FF', marginBottom: 20,
                    fontWeight: 300,
                }}>{icon}</div>
            )}
            <h3 style={{
                fontSize: 16, fontWeight: 600, color: '#333',
                margin: '0 0 8px', letterSpacing: '-0.2px',
            }}>{title}</h3>
            <p style={{
                fontSize: 13, color: '#999', margin: '0 0 24px',
                maxWidth: 320, lineHeight: 1.5,
            }}>{description}</p>
            {actionLabel && onAction && (
                <button
                    onClick={onAction}
                    style={{
                        padding: '10px 24px', borderRadius: 10,
                        background: '#0047FF', color: '#fff', border: 'none',
                        fontSize: 13, fontWeight: 600, cursor: 'pointer',
                        boxShadow: '0 2px 8px rgba(0,71,255,0.2)',
                        transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                    }}
                >{actionLabel}</button>
            )}
        </div>
    )
}
