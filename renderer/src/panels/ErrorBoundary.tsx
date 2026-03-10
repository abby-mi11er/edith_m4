import { Component, ErrorInfo, ReactNode } from 'react'

/**
 * §2.1: React Error Boundary — catches render errors and displays a recovery UI
 * instead of crashing the whole app.
 */

interface Props {
    children: ReactNode
    fallback?: ReactNode
}

interface State {
    hasError: boolean
    error: Error | null
    errorCount: number
}

export class ErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props)
        this.state = { hasError: false, error: null, errorCount: 0 }
    }

    static getDerivedStateFromError(error: Error): Partial<State> {
        return { hasError: true, error }
    }

    componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error('[ErrorBoundary] Caught error:', error, errorInfo)
        this.setState(prev => ({ errorCount: prev.errorCount + 1 }))

        // Crash logging — persist to localStorage for debugging
        try {
            const crashes = JSON.parse(localStorage.getItem('edith_crash_log') || '[]')
            crashes.push({
                ts: new Date().toISOString(),
                error: error.message,
                stack: error.stack?.slice(0, 500),
                component: errorInfo.componentStack?.slice(0, 300),
            })
            localStorage.setItem('edith_crash_log', JSON.stringify(crashes.slice(-20)))
        } catch { /* localStorage unavailable */ }

        // Report to backend (fire-and-forget)
        try {
            fetch('/api/monitoring/health', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: 'frontend_crash',
                    error: error.message,
                    timestamp: Date.now(),
                }),
            }).catch(() => { })
        } catch { /* offline */ }
    }

    handleRetry = () => {
        this.setState({ hasError: false, error: null })
    }

    render() {
        if (this.state.hasError) {
            if (this.props.fallback) {
                return this.props.fallback
            }

            return (
                <div className="error-boundary">
                    <div className="error-boundary__inner">
                        <div className="error-boundary__icon"></div>
                        <h3 className="error-boundary__title">Something went wrong</h3>
                        <p className="error-boundary__message">
                            {this.state.error?.message || 'An unexpected error occurred'}
                        </p>
                        <div className="error-boundary__actions">
                            <button
                                className="error-boundary__retry"
                                onClick={this.handleRetry}
                            >
                                Try Again
                            </button>
                            <button
                                className="error-boundary__reload"
                                onClick={() => window.location.reload()}
                            >
                                Reload App
                            </button>
                        </div>
                        {this.state.errorCount > 2 && (
                            <p className="error-boundary__hint">
                                This error has occurred {this.state.errorCount} times.
                                You may need to reload the application.
                            </p>
                        )}
                    </div>
                </div>
            )
        }

        return this.props.children
    }
}
