import React, { Component, ErrorInfo, ReactNode } from 'react'

interface Props {
    panelName: string
    children: ReactNode
}

interface State {
    hasError: boolean
    error: Error | null
}

/**
 * PanelErrorBoundary — catches render errors in individual panels
 * so one crashing panel doesn't take down the entire app.
 */
export class PanelErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props)
        this.state = { hasError: false, error: null }
    }

    static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error }
    }

    componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error(`[PanelErrorBoundary] ${this.props.panelName} crashed:`, error, errorInfo)
    }

    render() {
        if (this.state.hasError) {
            return (
                <div style={{
                    padding: 32, textAlign: 'center', color: 'var(--text-secondary, #888)',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12,
                    minHeight: 200, justifyContent: 'center',
                }}>
                    <div style={{ fontSize: 32 }}><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg></div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>
                        {this.props.panelName} encountered an error
                    </div>
                    <div style={{ fontSize: 11, opacity: 0.6, maxWidth: 400 }}>
                        {this.state.error?.message || 'Unknown error'}
                    </div>
                    <button
                        onClick={() => this.setState({ hasError: false, error: null })}
                        style={{
                            padding: '8px 20px', borderRadius: 8, fontSize: 12,
                            background: 'var(--accent, #0047FF)', color: '#fff',
                            border: 'none', cursor: 'pointer', fontWeight: 600,
                            marginTop: 8,
                        }}
                    >
                        Retry
                    </button>
                </div>
            )
        }
        return this.props.children
    }
}

export default PanelErrorBoundary
