/**
 * DevOps Panel — Jarvis, Infrastructure, Maintenance, Security
 * ═════════════════════════════════════════════════════════════
 *
 * IMPROVEMENTS APPLIED:
 * ActionButton with loading spinners on all 34 buttons
 * Confirm dialog on destructive actions (Wipe, Cache Invalidate)
 * ResultDisplay with structured rendering
 * usePolling with cleanup
 * Typed state interfaces
 * Error toasts instead of silent catch
 */
import { useState, useCallback } from 'react'
import '../styles/lobe-panels.css'
import '../styles/citadel-light.css'
import '../styles/launch-readiness.css'
import { usePanelTracker, useExport } from '../hooks/usePanelImprovements'
import { useApiAction, usePolling } from '../hooks/useApiAction'
import { ActionButton, ResultDisplay } from '../components/ActionComponents'

interface WatcherStatus { status?: string; alerts_count?: number }
interface CacheStats { hits?: number; size?: number | string }

export function DevOpsPanel() {
 usePanelTracker('DevOps')
 const { exportJSON } = useExport()
 const [watcherStatus, setWatcherStatus] = useState<WatcherStatus | null>(null)
 const [maintenanceStatus, setMaintenanceStatus] = useState<{ status?: string } | null>(null)
 const [cacheStats, setCacheStats] = useState<CacheStats | null>(null)
 const api = useApiAction({ showErrorToast: true })

 const fetchState = useCallback(async () => {
 try {
 const [ws, ms, cs] = await Promise.all([
 fetch('/api/jarvis/watcher/status').then(r => r.ok ? r.json() : null).catch(() => null),
 fetch('/api/maintenance/status').then(r => r.ok ? r.json() : null).catch(() => null),
 fetch('/api/infra/cache/stats').then(r => r.ok ? r.json() : null).catch(() => null),
 ])
 setWatcherStatus(ws)
 setMaintenanceStatus(ms)
 setCacheStats(cs)
 } catch { /* backend offline — degrade gracefully */ }
 }, [])

 usePolling(fetchState, 12000)

 const action = useCallback(async (endpoint: string, method = 'POST', body: Record<string, any> = {}) => {
 const result = await api.execute(endpoint, method as any, body)
 if (result) fetchState()
 return result
 }, [api, fetchState])

 return (
 <div role="region" data-panel-id="devops" aria-label="DevOps Panel" className="lobe-panel citadel-light">
 <div className="lobe-panel__header">
 <div>
 <div className="lobe-panel__title"> DevOps</div>
 <div className="lobe-panel__subtitle">Jarvis automation, infrastructure, maintenance, security</div>
 </div>
 {maintenanceStatus && <span className="lobe-chip lobe-chip--active">Maint: {maintenanceStatus.status || 'idle'}</span>}
 </div>

 {/* ── Jarvis Watcher ────────────────────────────── */}
 <div className="lobe-card lobe-card--devops">
 <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--devops" /> Jarvis Watcher</div>
 <div className="lobe-stat-row">
 <div className="lobe-stat"><div className="lobe-stat__value">{watcherStatus?.status || '—'}</div><div className="lobe-stat__label">Status</div></div>
 <div className="lobe-stat"><div className="lobe-stat__value">{watcherStatus?.alerts_count || 0}</div><div className="lobe-stat__label">Alerts</div></div>
 </div>
 <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
 <ActionButton label="Start" variant="devops" onClick={() => action('/api/jarvis/watcher/start')} />
 <ActionButton label="Stop" variant="devops" onClick={() => action('/api/jarvis/watcher/stop')} />
 <ActionButton label="Alerts" variant="devops" onClick={() => action('/api/jarvis/watcher/alerts', 'GET')} />
 </div>
 </div>

 {/* ── Jarvis Sandbox ────────────────────────────── */}
 <div className="lobe-card lobe-card--devops">
 <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--devops" /> Jarvis Sandbox</div>
 <ul className="lobe-route-list">
 <li className="lobe-route"><span className="lobe-route__desc">Run Sandbox</span>
 <ActionButton label="Run" variant="devops" onClick={() => action('/api/jarvis/sandbox/run')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">Queue Status</span>
 <ActionButton label="View" variant="devops" onClick={() => action('/api/jarvis/sandbox/queue', 'GET')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">Morning Briefing</span>
 <ActionButton label="Brief" variant="devops" onClick={() => action('/api/jarvis/morning-briefing', 'GET')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">System Online</span>
 <ActionButton label="Check" variant="devops" onClick={() => action('/api/jarvis/system-online', 'GET')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">Save Env</span>
 <ActionButton label="Save" variant="devops" onClick={() => action('/api/jarvis/save-env')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">Comments</span>
 <ActionButton label="View" variant="devops" onClick={() => action('/api/jarvis/comments', 'GET')} /></li>
 </ul>
 </div>

 {/* ── Infrastructure ────────────────────────────── */}
 <div className="lobe-card lobe-card--devops">
 <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--devops" /> Infrastructure</div>
 <div className="lobe-stat-row">
 <div className="lobe-stat"><div className="lobe-stat__value">{cacheStats?.hits ?? '—'}</div><div className="lobe-stat__label">Cache Hits</div></div>
 <div className="lobe-stat"><div className="lobe-stat__value">{cacheStats?.size ?? '—'}</div><div className="lobe-stat__label">Cache Size</div></div>
 </div>
 <ul className="lobe-route-list" style={{ marginTop: 8 }}>
 <li className="lobe-route"><span className="lobe-route__desc">Invalidate Cache</span>
 <ActionButton label="Clear" variant="devops" confirm="Clear ALL cached data? This may temporarily slow responses." onClick={() => action('/api/infra/cache/invalidate')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">Parallel Search</span>
 <ActionButton label="Test" variant="devops" onClick={() => action('/api/infra/parallel-search')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">Query Plan</span>
 <ActionButton label="View" variant="devops" onClick={() => action('/api/infra/query-plan')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">Reindex Scan</span>
 <ActionButton label="Scan" variant="devops" onClick={() => action('/api/infra/reindex/scan')} /></li>
 </ul>
 </div>

 {/* ── Security ──────────────────────────────────── */}
 <div className="lobe-card lobe-card--devops">
 <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--devops" /> Security</div>
 <ul className="lobe-route-list">
 <li className="lobe-route"><span className="lobe-route__desc">Anomaly Alerts</span>
 <ActionButton label="View" variant="devops" onClick={() => action('/api/security/anomaly/alerts', 'GET')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">Anomaly Stats</span>
 <ActionButton label="View" variant="devops" onClick={() => action('/api/security/anomaly/stats', 'GET')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">Security Logs</span>
 <ActionButton label="List" variant="devops" onClick={() => action('/api/security/logs/list', 'GET')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">Save Logs</span>
 <ActionButton label="Save" variant="devops" onClick={() => action('/api/security/logs/save')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">Soul Init</span>
 <ActionButton label="Init" variant="devops" onClick={() => action('/api/security/soul/init')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">Soul Verify</span>
 <ActionButton label="Verify" variant="devops" onClick={() => action('/api/security/soul/verify')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">Secure Wipe</span>
 <ActionButton label=" Wipe" variant="devops"
 confirm=" DESTRUCTIVE: This will securely wipe all session data from RAM. Are you absolutely sure?"
 onClick={() => action('/api/security/wipe')} /></li>
 </ul>
 </div>

 {/* ── Pipeline Improvements ──────────────────── */}
 <div className="lobe-card lobe-card--devops">
 <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--devops" /> Pipeline Improvements</div>
 <ul className="lobe-route-list">
 <li className="lobe-route"><span className="lobe-route__desc">Integration (OpenAlex/Zotero/ORCID)</span>
 <ActionButton label="Run" variant="devops" onClick={() => action('/api/pipelines/integration-improvements')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">PhD-OS (Artifacts/Linking/Decay)</span>
 <ActionButton label="Run" variant="devops" onClick={() => action('/api/pipelines/phd-os-improvements')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">Pipeline DAG (Orchestration)</span>
 <ActionButton label="Run" variant="devops" onClick={() => action('/api/pipelines/pipeline-improvements')} /></li>
 <li className="lobe-route"><span className="lobe-route__desc">Training (DPO/Curriculum/Ablation)</span>
 <ActionButton label="Run" variant="devops" onClick={() => action('/api/pipelines/training-improvements')} /></li>
 </ul>
 </div>

 {/* ── System Commands ──────────────────────────── */}
 <div className="lobe-card lobe-card--full lobe-card--devops">
 <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--devops" /> System</div>
 <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
 <ActionButton label="Boot" variant="devops" onClick={() => action('/api/boot', 'GET')} />
 <ActionButton label="Init Vault" variant="devops" onClick={() => action('/api/vault/init')} />
 <ActionButton label="Run Maint" variant="devops" onClick={() => action('/api/maintenance/run')} />
 <ActionButton label="RAG Priority" variant="devops" onClick={() => action('/api/rag/priority', 'GET')} />
 <ActionButton label="Recent Audit" variant="devops" onClick={() => action('/api/audit/recent', 'GET')} />
 <ActionButton label="Atlas LOD" variant="devops" onClick={() => action('/api/atlas/lod', 'GET')} />
 <ActionButton label="Theme" variant="devops" onClick={() => action('/api/theme', 'GET')} />
 <ActionButton label="HUD HTML" variant="devops" onClick={() => action('/api/hud/html', 'GET')} />
 </div>
 </div>

 {/* ── Result ────────────────────────────────────── */}
 <ResultDisplay data={api.data} error={api.error} loading={api.loading} endpoint={api.endpoint} variant="devops" />
 </div>
 )
}

export default DevOpsPanel
