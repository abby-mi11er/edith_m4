/**
 * Citadel Telemetry — Anonymous Usage Analytics
 * ═══════════════════════════════════════════════
 * Opt-in telemetry for understanding feature usage,
 * performance, and error rates. All data stays local
 * unless explicitly exported.
 *
 * Google Launch Requirement: Product analytics pipeline
 */

interface TelemetryEvent {
    type: 'panel_visit' | 'action' | 'error' | 'perf' | 'search'
    panel?: string
    action?: string
    duration_ms?: number
    error?: string
    timestamp: number
}

interface PerformanceMetric {
    panel: string
    loadTime: number
    timestamp: number
}

class CitadelTelemetry {
    private events: TelemetryEvent[] = []
    private perfMetrics: PerformanceMetric[] = []
    private panelVisits: Record<string, number> = {}
    private sessionStart = Date.now()
    private enabled = false

    constructor() {
        // Opt-in: check localStorage preference
        try {
            this.enabled = localStorage.getItem('edith_telemetry') === 'true'
            const saved = localStorage.getItem('edith_panel_visits')
            if (saved) this.panelVisits = JSON.parse(saved)
        } catch { /* clean state */ }
    }

    /** Enable/disable telemetry */
    setEnabled(on: boolean) {
        this.enabled = on
        try { localStorage.setItem('edith_telemetry', on ? 'true' : 'false') } catch { }
    }

    isEnabled() { return this.enabled }

    /** Track a panel visit */
    trackPanelVisit(panel: string) {
        if (!this.enabled) return
        this.panelVisits[panel] = (this.panelVisits[panel] || 0) + 1
        this.events.push({ type: 'panel_visit', panel, timestamp: Date.now() })
        this._persist()
    }

    /** Track an action (button click, API call) */
    trackAction(action: string, panel?: string) {
        if (!this.enabled) return
        this.events.push({ type: 'action', action, panel, timestamp: Date.now() })
    }

    /** Track an error */
    trackError(error: string, panel?: string) {
        if (!this.enabled) return
        this.events.push({ type: 'error', error, panel, timestamp: Date.now() })
    }

    /** Track panel load performance */
    trackPerformance(panel: string, loadTime: number) {
        if (!this.enabled) return
        this.perfMetrics.push({ panel, loadTime, timestamp: Date.now() })
        this.events.push({ type: 'perf', panel, duration_ms: loadTime, timestamp: Date.now() })
    }

    /** Track a search query */
    trackSearch(query: string) {
        if (!this.enabled) return
        this.events.push({ type: 'search', action: query, timestamp: Date.now() })
    }

    /** Get analytics summary */
    getSummary() {
        const sessionDuration = Date.now() - this.sessionStart
        const errorCount = this.events.filter(e => e.type === 'error').length
        const avgLoadTime = this.perfMetrics.length > 0
            ? Math.round(this.perfMetrics.reduce((s, m) => s + m.loadTime, 0) / this.perfMetrics.length)
            : 0

        return {
            sessionDuration_ms: sessionDuration,
            totalEvents: this.events.length,
            panelVisits: { ...this.panelVisits },
            mostUsedPanel: Object.entries(this.panelVisits)
                .sort(([, a], [, b]) => b - a)[0]?.[0] || 'none',
            errorCount,
            avgLoadTime_ms: avgLoadTime,
            searchCount: this.events.filter(e => e.type === 'search').length,
        }
    }

    /** Export all events as JSON (for user download) */
    exportData(): string {
        return JSON.stringify({
            summary: this.getSummary(),
            events: this.events,
            performance: this.perfMetrics,
        }, null, 2)
    }

    /** Clear all telemetry data */
    clear() {
        this.events = []
        this.perfMetrics = []
        this.panelVisits = {}
        try { localStorage.removeItem('edith_panel_visits') } catch { }
    }

    private _persist() {
        try {
            localStorage.setItem('edith_panel_visits', JSON.stringify(this.panelVisits))
        } catch { /* quota exceeded — discard */ }
    }
}

// Singleton
export const telemetry = new CitadelTelemetry()
export default telemetry
