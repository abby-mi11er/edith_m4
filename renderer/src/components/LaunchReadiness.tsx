/**
 * Reusable Launch-Readiness Components
 * ═════════════════════════════════════
 * Skeleton loaders, error boundaries, toasts,
 * empty states, and accessibility wrappers.
 * Shared across all 21 panels.
 */
import { Component, ReactNode, useState, useEffect, useCallback, Suspense, lazy, createContext, useContext } from 'react'
import '../styles/launch-readiness.css'

// ═══════════════════════════════════════════════
// § 1. Skeleton Loaders
// ═══════════════════════════════════════════════

/** Generic skeleton card — mimics a glass panel card while loading */
export function SkeletonCard({ lines = 3, hasStats = false, hasButtons = false }: {
    lines?: number; hasStats?: boolean; hasButtons?: boolean
}) {
    return (
        <div className="skeleton-card" role="status" aria-label="Loading content">
            <div className="skeleton-card__header">
                <div className="skeleton-card__dot" />
                <div className="skeleton-card__title" />
            </div>
            {hasStats && (
                <div className="skeleton-card__stat-row">
                    <div className="skeleton-card__stat" />
                    <div className="skeleton-card__stat" />
                    <div className="skeleton-card__stat" />
                </div>
            )}
            {Array.from({ length: lines }).map((_, i) => (
                <div key={i} className={`skeleton-card__line skeleton-card__line--${i === 0 ? 'full' : i === lines - 1 ? 'short' : 'medium'}`} />
            ))}
            {hasButtons && (
                <div className="skeleton-card__button-row">
                    <div className="skeleton-card__button" />
                    <div className="skeleton-card__button" />
                    <div className="skeleton-card__button" />
                </div>
            )}
        </div>
    )
}

/** Full panel skeleton — shown while a panel tab is loading */
export function PanelSkeleton({ cards = 4, columns = 2 }: { cards?: number; columns?: number }) {
    return (
        <div className="skeleton-panel" role="status" aria-label="Loading panel">
            <div className="skeleton-panel__header">
                <div>
                    <div className="skeleton-panel__title" />
                    <div className="skeleton-panel__subtitle" />
                </div>
                <div className="skeleton-panel__chip" />
            </div>
            <div className="skeleton-panel__grid" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
                {Array.from({ length: cards }).map((_, i) => (
                    <SkeletonCard key={i} lines={i % 2 === 0 ? 3 : 2} hasStats={i === 0} hasButtons={i === 1} />
                ))}
            </div>
        </div>
    )
}


// ═══════════════════════════════════════════════
// § 2. Error Boundary
// ═══════════════════════════════════════════════

interface ErrorBoundaryState { hasError: boolean; error: Error | null }

export class PanelErrorBoundary extends Component<
    { children: ReactNode; panelName: string; onRetry?: () => void },
    ErrorBoundaryState
> {
    state: ErrorBoundaryState = { hasError: false, error: null }

    static getDerivedStateFromError(error: Error): ErrorBoundaryState {
        return { hasError: true, error }
    }

    componentDidCatch(error: Error, info: any) {
        console.error(`[${this.props.panelName}] Panel error:`, error, info)
    }

    render() {
        if (this.state.hasError) {
            return (
                <div className="empty-state" role="alert">
                    <div className="empty-state__icon"></div>
                    <h3 className="empty-state__title">{this.props.panelName} encountered an error</h3>
                    <p className="empty-state__desc">{this.state.error?.message || 'An unexpected error occurred'}</p>
                    <button
                        className="empty-state__action"
                        onClick={() => {
                            this.setState({ hasError: false, error: null })
                            this.props.onRetry?.()
                        }}
                        aria-label={`Retry loading ${this.props.panelName}`}
                    >
                        Retry
                    </button>
                </div>
            )
        }
        return this.props.children
    }
}


// ═══════════════════════════════════════════════
// § 3. Toast Notification System
// ═══════════════════════════════════════════════

export type ToastType = 'success' | 'error' | 'warning' | 'info'

export interface Toast {
    id: string
    type: ToastType
    message: string
    retry?: () => void
    duration?: number
}

interface ToastContextValue {
    addToast: (type: ToastType, message: string, options?: { retry?: () => void; duration?: number }) => void
    removeToast: (id: string) => void
}

const ToastContext = createContext<ToastContextValue>({
    addToast: () => { },
    removeToast: () => { },
})

export function useToast() {
    return useContext(ToastContext)
}

const TOAST_ICONS: Record<ToastType, string> = {
    success: '',
    error: '',
    warning: '',
    info: 'ℹ',
}

export function ToastSystem({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<Toast[]>([])

    const addToast = useCallback((type: ToastType, message: string, options?: { retry?: () => void; duration?: number }) => {
        const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        const duration = options?.duration ?? (type === 'error' ? 8000 : 4000)
        setToasts(prev => [...prev.slice(-4), { id, type, message, retry: options?.retry, duration }])
        if (duration > 0) {
            setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), duration)
        }
    }, [])

    const removeToast = useCallback((id: string) => {
        setToasts(prev => prev.filter(t => t.id !== id))
    }, [])

    return (
        <ToastContext.Provider value={{ addToast, removeToast }}>
            {children}
            <div className="toast-container" role="region" aria-label="Notifications" aria-live="polite">
                {toasts.map(t => (
                    <div key={t.id} className={`toast toast--${t.type}`} role="alert">
                        <span className="toast__icon">{TOAST_ICONS[t.type]}</span>
                        <span className="toast__message">{t.message}</span>
                        {t.retry && <button className="toast__retry" onClick={t.retry} aria-label="Retry action">Retry</button>}
                        <button className="toast__close" onClick={() => removeToast(t.id)} aria-label="Dismiss notification">×</button>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    )
}


// ═══════════════════════════════════════════════
// § 4. Empty States
// ═══════════════════════════════════════════════

export function EmptyState({ icon, title, description, actionLabel, onAction }: {
    icon: string; title: string; description: string
    actionLabel?: string; onAction?: () => void
}) {
    return (
        <div className="empty-state" role="status">
            <div className="empty-state__icon">{icon}</div>
            <h3 className="empty-state__title">{title}</h3>
            <p className="empty-state__desc">{description}</p>
            {actionLabel && onAction && (
                <button className="empty-state__action" onClick={onAction} aria-label={actionLabel}>
                    {actionLabel}
                </button>
            )}
        </div>
    )
}


// ═══════════════════════════════════════════════
// § 5. Offline Indicator
// ═══════════════════════════════════════════════

export function OfflineIndicator() {
    const [isOffline, setIsOffline] = useState(!navigator.onLine)

    useEffect(() => {
        const goOffline = () => setIsOffline(true)
        const goOnline = () => setIsOffline(false)
        window.addEventListener('offline', goOffline)
        window.addEventListener('online', goOnline)
        return () => {
            window.removeEventListener('offline', goOffline)
            window.removeEventListener('online', goOnline)
        }
    }, [])

    if (!isOffline) return null
    return (
        <div className="offline-banner" role="alert" aria-live="assertive">
            <span></span> Offline — Bolt is still sovereign. Network features paused.
        </div>
    )
}


// ═══════════════════════════════════════════════
// § 6. Stale Data Banner
// ═══════════════════════════════════════════════

export function StaleBanner({ lastUpdate, onRefresh }: { lastUpdate: number; onRefresh: () => void }) {
    const age = Date.now() - lastUpdate
    if (age < 30000) return null // Less than 30s = fresh

    const label = age > 300000 ? `${Math.floor(age / 60000)}m ago` :
        age > 60000 ? `${Math.floor(age / 60000)}m ago` : `${Math.floor(age / 1000)}s ago`

    return (
        <div className="stale-banner" role="status">
            <span>Last updated {label}</span>
            <button className="stale-banner__refresh" onClick={onRefresh} aria-label="Refresh data">↻ Refresh</button>
        </div>
    )
}


// ═══════════════════════════════════════════════
// § 7. Fetch with Toast (error-handling wrapper)
// ═══════════════════════════════════════════════

/** Wraps fetch() with automatic toast notifications on error + retry */
export function useFetchWithToast() {
    const { addToast } = useToast()

    return useCallback(async (
        endpoint: string,
        options?: RequestInit & { silent?: boolean },
    ): Promise<any> => {
        try {
            const res = await fetch(endpoint, options)
            if (!res.ok) {
                const msg = `${endpoint} returned ${res.status}`
                if (!options?.silent) {
                    addToast('error', msg, {
                        retry: () => fetch(endpoint, options),
                    })
                }
                return null
            }
            return await res.json()
        } catch (err: any) {
            if (!options?.silent) {
                addToast('error', `${endpoint.split('/').pop()} unavailable`, {
                    retry: () => fetch(endpoint, options),
                })
            }
            return null
        }
    }, [addToast])
}


// ═══════════════════════════════════════════════
// § 8. Lazy Panel Loader (code-split wrapper)
// ═══════════════════════════════════════════════

/** Wraps React.lazy() with skeleton + error boundary */
export function LazyPanel({ loader, name }: { loader: () => Promise<{ default: any }>; name: string }) {
    const LazyComponent = lazy(loader)
    return (
        <PanelErrorBoundary panelName={name}>
            <Suspense fallback={<PanelSkeleton cards={4} />}>
                <LazyComponent />
            </Suspense>
        </PanelErrorBoundary>
    )
}
