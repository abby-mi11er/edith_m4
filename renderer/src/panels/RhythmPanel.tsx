/**
 * Rhythm Panel — Theory Map, Session State, Intel Reports
 * ═══════════════════════════════════════════════════════════
 *
 * IMPROVEMENTS APPLIED:
 * ActionButton with loading spinners on all 33 buttons
 * ResultDisplay with structured rendering
 * usePolling with cleanup
 * Error toasts instead of silent catch
 */
import { useState, useCallback } from 'react'
import '../styles/lobe-panels.css'
import '../styles/citadel-light.css'
import '../styles/launch-readiness.css'
import { usePanelTracker, useExport } from '../hooks/usePanelImprovements'
import { useApiAction, usePolling } from '../hooks/useApiAction'
import { ActionButton, ResultDisplay } from '../components/ActionComponents'

export function RhythmPanel() {
    usePanelTracker('Rhythm')
    const { exportJSON } = useExport()
    const [states, setStates] = useState<{ name?: string; saved?: string }[]>([])
    const [query, setQuery] = useState('')
    const api = useApiAction({ showErrorToast: true })

    const fetchState = useCallback(async () => {
        try {
            const s = await fetch('/api/rhythm/states').then(r => r.ok ? r.json() : []).catch(() => [])
            setStates(Array.isArray(s) ? s : s?.states || [])
        } catch { /* backend offline */ }
    }, [])

    usePolling(fetchState, 15000)

    const action = useCallback(async (endpoint: string, method = 'POST', body: Record<string, any> = {}) => {
        const result = await api.execute(endpoint, method as any, method === 'POST' ? { ...body, query, text: query } : undefined)
        if (result) fetchState()
        return result
    }, [api, query, fetchState])

    return (
        <div role="region" data-panel-id="rhythm" aria-label="Rhythm Panel" className="lobe-panel citadel-light">
            <div className="lobe-panel__header">
                <div>
                    <div className="lobe-panel__title"> Rhythm</div>
                    <div className="lobe-panel__subtitle">Theory map, session states, intel reports, vibe coding, connectome</div>
                </div>
            </div>

            {/* ── Query Input ──────────────────────────────── */}
            <div className="lobe-card lobe-card--full lobe-card--rhythm">
                <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--rhythm" /> Input</div>
                <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Topic, code prompt, or theory concept..."
                    style={{ width: '100%', padding: 8, border: '1px solid rgba(0,0,0,0.06)', borderRadius: 8, fontSize: 11, fontFamily: 'inherit', background: 'rgba(0,0,0,0.01)' }} />
            </div>

            {/* ── Rhythm Core ──────────────────────────────── */}
            <div className="lobe-card lobe-card--rhythm">
                <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--rhythm" /> Rhythm Core</div>
                <ul className="lobe-route-list">
                    <li className="lobe-route"><span className="lobe-route__desc">Theory Map</span><ActionButton label="View" variant="rhythm" onClick={() => action('/api/rhythm/theory-map')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Intel Report</span><ActionButton label="Generate" variant="rhythm" onClick={() => action('/api/rhythm/intel-report')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Efficiency</span><ActionButton label="Check" variant="rhythm" onClick={() => action('/api/rhythm/efficiency', 'GET')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Hardware Match</span><ActionButton label="Check" variant="rhythm" onClick={() => action('/api/rhythm/hardware', 'GET')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Save State</span><ActionButton label="Save" variant="rhythm" onClick={() => action('/api/rhythm/save-state')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Restore State</span><ActionButton label="Restore" variant="rhythm" onClick={() => action('/api/rhythm/restore-state')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Quarterly Merge</span><ActionButton label="Merge" variant="rhythm" onClick={() => action('/api/rhythm/quarterly-merge')} /></li>
                </ul>
                {states.length > 0 && (
                    <div className="lobe-log" style={{ marginTop: 8 }}>
                        {states.slice(0, 5).map((s, i) => <div key={i} className="lobe-log__entry">{s.name || JSON.stringify(s).slice(0, 80)}</div>)}
                    </div>
                )}
            </div>

            {/* ── Vibe Coding ──────────────────────────────── */}
            <div className="lobe-card lobe-card--rhythm">
                <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--rhythm" /> Vibe Coding</div>
                <ul className="lobe-route-list">
                    <li className="lobe-route"><span className="lobe-route__desc">Generate Code</span><ActionButton label="Generate" variant="rhythm" onClick={() => action('/api/vibe/generate')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Execute</span><ActionButton label="Run" variant="rhythm" onClick={() => action('/api/vibe/execute')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Explain</span><ActionButton label="Explain" variant="rhythm" onClick={() => action('/api/vibe/explain')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Datasets</span><ActionButton label="View" variant="rhythm" onClick={() => action('/api/vibe/datasets', 'GET')} /></li>
                </ul>
            </div>

            {/* ── Connectome & Logic ────────────────────────── */}
            <div className="lobe-card lobe-card--rhythm">
                <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--rhythm" /> Connectome & Logic</div>
                <ul className="lobe-route-list">
                    <li className="lobe-route"><span className="lobe-route__desc">Logic Audit</span><ActionButton label="Audit" variant="rhythm" onClick={() => action('/api/connectome/audit')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Causal Proof</span><ActionButton label="Prove" variant="rhythm" onClick={() => action('/api/connectome/causal-proof')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Socratic Process</span><ActionButton label="Process" variant="rhythm" onClick={() => action('/api/socratic/process')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Socratic Resolve</span><ActionButton label="Resolve" variant="rhythm" onClick={() => action('/api/socratic/resolve')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Socratic Sandbox</span><ActionButton label="Sandbox" variant="rhythm" onClick={() => action('/api/socratic/sandbox')} /></li>
                </ul>
            </div>

            {/* ── Tools Extension ──────────────────────────── */}
            <div className="lobe-card lobe-card--rhythm">
                <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--rhythm" /> Tools</div>
                <ul className="lobe-route-list">
                    <li className="lobe-route"><span className="lobe-route__desc">Lit Map</span><ActionButton label="Generate" variant="rhythm" onClick={() => action('/api/tools/lit-map')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">OCR</span><ActionButton label="Scan" variant="rhythm" onClick={() => action('/api/tools/ocr')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Ring Summarize</span><ActionButton label="Summarize" variant="rhythm" onClick={() => action('/api/tools/ring-summarize')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Scrape Citations</span><ActionButton label="Scrape" variant="rhythm" onClick={() => action('/api/tools/scrape-citations')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Route Map</span><ActionButton label="View" variant="rhythm" onClick={() => action('/api/tools/route-map', 'GET')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Models</span><ActionButton label="List" variant="rhythm" onClick={() => action('/api/tools/models', 'GET')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">NPU Tune</span><ActionButton label="Tune" variant="rhythm" onClick={() => action('/api/tools/npu/tune')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Quantize</span><ActionButton label="Run" variant="rhythm" onClick={() => action('/api/tools/quantize')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Speculative</span><ActionButton label="Run" variant="rhythm" onClick={() => action('/api/tools/speculative')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Study Start</span><ActionButton label="Start" variant="rhythm" onClick={() => action('/api/tools/study/start')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Study Status</span><ActionButton label="Check" variant="rhythm" onClick={() => action('/api/tools/study/status', 'GET')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Study End</span><ActionButton label="End" variant="rhythm" onClick={() => action('/api/tools/study/end')} /></li>
                </ul>
            </div>

            {/* ── Monitor Extension ────────────────────────── */}
            <div className="lobe-card lobe-card--rhythm">
                <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--rhythm" /> Monitor</div>
                <ul className="lobe-route-list">
                    <li className="lobe-route"><span className="lobe-route__desc">Ghost Variables</span><ActionButton label="Scan" variant="rhythm" onClick={() => action('/api/monitor/ghost-variables')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Integrity Check</span><ActionButton label="Check" variant="rhythm" onClick={() => action('/api/monitor/integrity', 'GET')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Overnight Report</span><ActionButton label="View" variant="rhythm" onClick={() => action('/api/monitor/overnight', 'GET')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Full Report</span><ActionButton label="Generate" variant="rhythm" onClick={() => action('/api/monitor/report', 'GET')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Vitals</span><ActionButton label="View" variant="rhythm" onClick={() => action('/api/monitor/vitals', 'GET')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Dream Status</span><ActionButton label="Check" variant="rhythm" onClick={() => action('/api/dream/status', 'GET')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Night Cycle</span><ActionButton label="Trigger" variant="rhythm" onClick={() => action('/api/rhythm/night-cycle')} /></li>
                </ul>
            </div>

            {/* ── Result ────────────────────────────────────── */}
            <ResultDisplay data={api.data} error={api.error} loading={api.loading} endpoint={api.endpoint} variant="rhythm" />
        </div>
    )
}

export default RhythmPanel
