import { useEffect, useState, useCallback, lazy, Suspense, startTransition } from 'react'
import './lib/fetchInterceptor' // Global: auto JWT auth, retry, dedup on all fetch() calls
import { useEdithStore } from './store'
import { useCitadelState } from './lib/citadel_master_ui_connector'
import './styles/neural-spine.css'
import './styles/launch-readiness.css'
import './styles/responsive.css'
import './styles/explanatory-modes.css'
import './styles/sensory-engineering.css'
import './styles/resilience-ui.css'
import { setupA11y } from './lib/a11y'
import './panels/tools-panel.css'
import './styles/suggestions-bar.css'
import SuggestionsBar from './components/SuggestionsBar'
import { ToastProvider, useToast } from './panels/ToastProvider'
import { ErrorBoundary } from './panels/ErrorBoundary'
import { PanelErrorBoundary, PanelSkeleton, OfflineIndicator } from './components/LaunchReadiness'
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts'
import PanelNav from './components/PanelNav'
import { EventBusToasts, ResilienceOverlay } from './components/ResilienceUI'

const SoulGauge = lazy(() => import('./components/SoulGauge'))
const StateWelding = lazy(() => import('./components/StateWelding'))
import './types/electron.d'

// ── Direct panel imports (eager-load for instant tab switching) ──
// Lazy loading caused React 18 "suspended while responding to synchronous
// input" crashes because Zustand state updates bypass startTransition.
import { ChatPanel } from './panels/ChatPanel'
import { NeuralHudPanel } from './panels/NeuralHudPanel'
import { SocraticChamberPanel } from './panels/SocraticChamberPanel'
import { ForensicWorkbenchPanel } from './panels/ForensicWorkbenchPanel'
import { CausalLabPanel } from './panels/CausalLabPanel'
import { CognitivePanel } from './panels/CognitivePanel'
import { OraclePanel } from './panels/OraclePanel'
import { DevOpsPanel } from './panels/DevOpsPanel'
import { RhythmPanel } from './panels/RhythmPanel'
// InspectorPanel removed — full-screen layout
import { LibraryPanel } from './panels/LibraryPanel'
import WelcomePage from './panels/WelcomePage'
import NotesPanel from './panels/NotesPanel'
import OpenAlexPanel from './panels/OpenAlexPanel'
import DoctorPanel from './panels/DoctorPanel'
import RunsPanel from './panels/RunsPanel'
import GraphPanel from './panels/GraphPanel'
import MapPanel from './panels/MapPanel'
import SetupWizard from './panels/SetupWizard'
import SettingsPanel from './panels/SettingsPanel'
import CommandPalette from './panels/CommandPalette'
import IndexingBanner from './panels/IndexingBanner'
import DatasetsPanel from './panels/DatasetsPanel'
import ToolsPanel from './panels/ToolsPanel'
import MissionMapPanel from './panels/MissionMapPanel'
import { AgentPanel } from './panels/AgentPanel'
import CockpitView from './components/CockpitView'
import OnboardingWizard from './components/OnboardingWizard'

/* ------------------------------------------------------------------ */
/*  Tab definitions — flat panel list                                   */
/* ------------------------------------------------------------------ */

const PANEL_SECTIONS = [
    {
        section: 'Research', items: [
            { id: 'chat', label: 'Winnie' },
            { id: 'documents', label: 'Library' },
            { id: 'search', label: 'Discover' },
            { id: 'home', label: 'Home' },
        ]
    },
    {
        section: 'Tools', items: [
            { id: 'tools', label: 'Vibe Coder' },
            { id: 'forensic', label: 'Methods Lab' },
            { id: 'atlas', label: 'Paper Dive' },
            { id: 'map', label: 'Citations' },
            { id: 'notes', label: 'Notes' },
            { id: 'datasets', label: 'Datasets' },
        ]
    },
    {
        section: 'Advanced', items: [
            { id: 'causal', label: 'Causal Lab' },
            { id: 'socratic', label: 'Socratic' },
            { id: 'oracle', label: 'Oracle' },
            { id: 'missions', label: 'Missions' },
            { id: 'agent', label: 'Agent' },
            { id: 'cockpit', label: 'Cockpit' },
            { id: 'cognitive', label: 'Security' },
            { id: 'hud', label: 'System Health' },
            { id: 'runs', label: 'Training' },
            { id: 'doctor', label: 'Doctor' },
            { id: 'rhythm', label: 'Rhythm' },
            { id: 'devops', label: 'DevOps' },
        ]
    },
    {
        section: 'Settings', items: [
            { id: 'settings', label: 'Settings' },
        ]
    },
] as const

// All valid panel IDs
const ALL_PANEL_IDS: string[] = PANEL_SECTIONS.flatMap(s => s.items.map(i => i.id))
type TabId = string

// Legacy compat — kept minimal
const NAV_TABS = PANEL_SECTIONS.flatMap(s => s.items.map(i => ({ id: i.id, label: i.label, letter: i.label[0], section: 'main' as const, space: 'top' as const })))

/* Legacy aliases — map old names to current panel IDs */
const TAB_ALIASES: Record<string, string> = {
    library: 'documents',
    discover: 'search',
    analysis: 'causal',
    system: 'hud',
    settings: 'settings',
}

// §14.9: Custom color themes
const THEME_OPTIONS = ['dark', 'light', 'solarized', 'nord', 'high-contrast'] as const
type ThemeOption = typeof THEME_OPTIONS[number]

// §14.5: Session persistence (resolves legacy tab IDs via TAB_ALIASES)
function resolveTab(id: string): TabId {
    if (ALL_PANEL_IDS.includes(id) || id === 'settings') return id
    return TAB_ALIASES[id] || 'home'
}
function loadSession(): { tab: TabId } {
    try {
        const s = JSON.parse(localStorage.getItem('edith_session') || '{}')
        return { tab: resolveTab(s.tab || 'chat') }
    } catch { return { tab: 'chat' } }
}
function saveSession(tab: TabId) {
    try { localStorage.setItem('edith_session', JSON.stringify({ tab })) } catch { }
}

// §14.3: Notification types
interface AppNotification {
    id: string
    message: string
    type: 'info' | 'success' | 'warning' | 'error'
    timestamp: number
    read: boolean
}

/* ------------------------------------------------------------------ */
/*   Loading skeleton for Suspense fallbacks                            */
/* ------------------------------------------------------------------ */
function LoadingSkeleton() {
    return (
        <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', height: '100vh', width: '100%',
            background: '#FAFAFA',
            fontFamily: '-apple-system, BlinkMacSystemFont, Inter, system-ui, sans-serif',
        }}>
            <div style={{ width: 280 }}>
                {[100, 60, 80, 40].map((w, i) => (
                    <div key={i} style={{
                        height: i === 0 ? 14 : 10, width: `${w}%`,
                        borderRadius: 6, marginBottom: i === 0 ? 20 : 10,
                        background: 'linear-gradient(90deg, #EAEAEA 25%, #F5F5F5 50%, #EAEAEA 75%)',
                        backgroundSize: '200% 100%',
                        animation: 'shimmer 1.5s ease-in-out infinite',
                    }} />
                ))}
            </div>
            <style>{`@keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }`}</style>
        </div>
    )
}

/* ------------------------------------------------------------------ */
/*  Fallback panel for tabs not yet implemented                        */
/* ------------------------------------------------------------------ */
function PlaceholderPanel({ name }: { name: string }) {
    return (
        <div className="placeholder-panel">
            <div className="placeholder-panel__inner">
                <div className="placeholder-panel__title">{name}</div>
                <p className="placeholder-panel__desc">This panel is loading. If this persists, restart the backend.</p>
            </div>
        </div>
    )
}

/* ------------------------------------------------------------------ */
/*  Direct panel renderer — one click, one panel                       */
/* ------------------------------------------------------------------ */
type PanelEntry = { label: string; render: () => React.ReactNode }
const PANEL_MAP: Record<string, PanelEntry> = {
    home: { label: 'Home', render: () => <WelcomePage /> },
    chat: { label: 'Winnie', render: () => <ChatPanel /> },
    agent: { label: 'Agent', render: () => <AgentPanel /> },
    missions: { label: 'Missions', render: () => <MissionMapPanel /> },
    notes: { label: 'Notes', render: () => <NotesPanel /> },
    documents: { label: 'Documents', render: () => <LibraryPanel /> },
    search: { label: 'Search', render: () => <OpenAlexPanel /> },
    atlas: { label: 'Atlas', render: () => <GraphPanel /> },
    map: { label: 'Map', render: () => <MapPanel /> },
    datasets: { label: 'Datasets', render: () => <DatasetsPanel /> },
    causal: { label: 'Causal Lab', render: () => <CausalLabPanel /> },
    socratic: { label: 'Socratic', render: () => <SocraticChamberPanel /> },
    forensic: { label: 'Forensic', render: () => <ForensicWorkbenchPanel /> },
    oracle: { label: 'Oracle', render: () => <OraclePanel /> },
    cockpit: { label: 'Cockpit', render: () => <CockpitView /> },
    cognitive: { label: 'Cognitive', render: () => <CognitivePanel /> },
    tools: { label: 'Method Lab', render: () => <ToolsPanel /> },
    hud: { label: 'Neural HUD', render: () => <NeuralHudPanel /> },
    doctor: { label: 'Doctor', render: () => <DoctorPanel /> },
    runs: { label: 'Training', render: () => <RunsPanel /> },
    devops: { label: 'DevOps', render: () => <DevOpsPanel /> },
    rhythm: { label: 'Rhythm', render: () => <RhythmPanel /> },
    settings: { label: 'Settings', render: () => <SettingsPanel /> },
}

function TabContent({ tab }: { tab: TabId }) {
    const [mountedTabs, setMountedTabs] = useState<TabId[]>(() => [tab])

    useEffect(() => {
        setMountedTabs(prev => (prev.includes(tab) ? prev : [...prev, tab]))
    }, [tab])

    return (
        <>
            {mountedTabs.map((panelId) => {
                const entry = PANEL_MAP[panelId]
                const label = entry?.label || panelId
                const panel = entry ? entry.render() : <PlaceholderPanel name={panelId} />
                const isActive = panelId === tab

                return (
                    <section
                        key={panelId}
                        className={`panel-stage ${isActive ? 'panel-stage--active' : 'panel-stage--inactive'}`}
                        aria-hidden={!isActive}
                    >
                        <ErrorBoundary fallback={
                            <div role="alert" style={{ padding: 40, textAlign: 'center' }}>
                                <h3>{label} panel encountered an error</h3>
                                <p style={{ color: 'var(--text-secondary)', margin: '12px 0' }}>This panel crashed but the rest of the app is still working.</p>
                                <button onClick={() => window.location.reload()} style={{ padding: '8px 16px', borderRadius: 6, border: '1px solid var(--border-primary)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>Reload App</button>
                            </div>
                        }>
                            <div className="panel-enter">
                                <PanelErrorBoundary panelName={label}>
                                    {panel}
                                </PanelErrorBoundary>
                            </div>
                        </ErrorBoundary>
                    </section>
                )
            })}
        </>
    )
}

/* ------------------------------------------------------------------ */
/*  Main app shell                                                     */
/* ------------------------------------------------------------------ */
function AppInner() {
    const {
        activeTab, setActiveTab,
        backendConnected, setBackendConnected,
        setupComplete, setSetupComplete,
        driveStatus, setDriveStatus,
        selectedModel,
        theme, setTheme,
        clearMessages,
    } = useEdithStore()

    /* setActiveTab now stores exact tool IDs; no aliasing needed */
    const setActiveTabResolved = useCallback((id: string) => {
        startTransition(() => setActiveTab(id))
    }, [setActiveTab])

    const { addToast } = useToast()
    const [paletteOpen, setPaletteOpen] = useState(false)
    const [dragOver, setDragOver] = useState(false)
    const [retrying, setRetrying] = useState(false)

    // First-visit keyboard shortcut hint
    const [showShortcutHint, setShowShortcutHint] = useState(() => {
        try { return !localStorage.getItem('edith_shortcut_hint_dismissed') } catch { return false }
    })

    // First-run onboarding
    const [showOnboarding, setShowOnboarding] = useState(() => {
        try { return !localStorage.getItem('edith_onboarding_complete') } catch { return false }
    })
    const completeOnboarding = useCallback(() => {
        setShowOnboarding(false)
        try { localStorage.setItem('edith_onboarding_complete', '1') } catch { }
    }, [])

    // §14.3: Notification center
    const [notifications, setNotifications] = useState<AppNotification[]>([])
    const [showNotifications, setShowNotifications] = useState(false)
    const unreadCount = notifications.filter(n => !n.read).length

    // §14.9: Custom theme
    const [currentTheme, setCurrentTheme] = useState<ThemeOption>(theme as ThemeOption || 'dark')
    const [showThemeMenu, setShowThemeMenu] = useState(false)

    // §14.10: Performance metrics
    const [perfMetrics, setPerfMetrics] = useState({ indexSize: 0, latency: 0, lastSync: '' })

    // §14.8: Responsive layout
    const [isMobile, setIsMobile] = useState(false)

    // §14.5: Restore session on mount
    useEffect(() => {
        setupA11y()
        const session = loadSession()
        if (session.tab) startTransition(() => setActiveTab(session.tab))
    }, [])

    // §14.5: Save session on tab change
    useEffect(() => {
        saveSession(activeTab as TabId)
    }, [activeTab])

    // §14.8: Responsive layout detection
    useEffect(() => {
        const check = () => setIsMobile(window.innerWidth < 768)
        check()
        window.addEventListener('resize', check)
        return () => window.removeEventListener('resize', check)
    }, [])

    // §14.10: Fetch performance metrics
    useEffect(() => {
        const fetchPerf = async () => {
            try {
                const res = await fetch('/api/status')
                if (res.ok) {
                    const data = await res.json()
                    setPerfMetrics({
                        indexSize: data.index_count || data.total_documents || 0,
                        latency: data.latency_ms || 0,
                        lastSync: data.last_index_time || '',
                    })
                }
            } catch { }
        }
        fetchPerf()
        const iv = setInterval(fetchPerf, 60000)
        return () => clearInterval(iv)
    }, [])

    // §14.3: Add notification helper
    const addNotification = useCallback((message: string, type: 'info' | 'success' | 'warning' | 'error' = 'info') => {
        setNotifications(prev => [{
            id: Date.now().toString(),
            message,
            type,
            timestamp: Date.now(),
            read: false,
        }, ...prev].slice(0, 50))
    }, [])

    // Keyboard shortcuts
    useKeyboardShortcuts({
        togglePalette: () => setPaletteOpen(prev => !prev),
        newChat: () => {
            clearMessages()
            startTransition(() => setActiveTabResolved('chat'))
            addToast('New conversation started', 'success')
            addNotification('New conversation started', 'success')
        },
        openSettings: () => {
            if (window.edithDesktop?.openSetup) {
                window.edithDesktop.openSetup()
            } else {
                startTransition(() => setActiveTabResolved('settings'))
            }
        },
    })

    // Check setup state on mount
    useEffect(() => {
        const checkSetup = async () => {
            if (window.edithDesktop) {
                try {
                    const state = await window.edithDesktop.getSetupState()
                    setSetupComplete(state.configured)
                } catch {
                    setSetupComplete(true)
                }
            }
        }
        checkSetup()
    }, [setSetupComplete])

    // Apply theme and verify mode on mount
    useEffect(() => {
        document.documentElement.setAttribute('data-theme', currentTheme)
    }, [currentTheme])

    // Apply verify mode
    const verifyMode = useEdithStore(s => s.verifyMode)
    useEffect(() => {
        document.documentElement.setAttribute('data-verify', String(verifyMode))
    }, [verifyMode])

    // Health check polling
    useEffect(() => {
        let wasConnected = backendConnected
        let checkCount = 0
        const check = async () => {
            try {
                const resp = await fetch('/api/status')
                const nowConnected = resp.ok
                if (nowConnected && !wasConnected) {
                    addToast('Backend connected', 'success')
                    addNotification('Backend reconnected', 'success')
                }
                wasConnected = nowConnected
                setBackendConnected(nowConnected)

                // §SEC: Refresh JWT token every ~5 minutes (every 30th check at 10s interval)
                checkCount++
                if (checkCount % 30 === 0) {
                    fetch('/api/auth/refresh', { method: 'POST', headers: { 'Authorization': `Bearer ${localStorage.getItem('edith_token') || ''}` } })
                        .then(r => r.json())
                        .then(d => { if (d.refreshed && d.token) localStorage.setItem('edith_token', d.token) })
                        .catch(() => { /* Token refresh is best-effort */ })
                }
            } catch {
                if (wasConnected) {
                    addToast('Backend disconnected', 'error')
                    addNotification('Backend disconnected', 'error')
                }
                wasConnected = false
                setBackendConnected(false)
            }
        }
        check()
        const interval = setInterval(check, 30000)
        return () => clearInterval(interval)
    }, [setBackendConnected, addToast]) // eslint-disable-line

    // Manual retry
    const handleRetry = useCallback(async () => {
        setRetrying(true)
        addToast('Reconnecting to backend...', 'info')
        try {
            if (window.edithDesktop?.restartBackend) {
                await window.edithDesktop.restartBackend()
            } else {
                const resp = await fetch('/api/status')
                setBackendConnected(resp.ok)
            }
        } catch {
            addToast('Retry failed -- is the server running?', 'error')
        } finally {
            setRetrying(false)
        }
    }, [setBackendConnected, addToast])

    // Drive event listener
    useEffect(() => {
        if (window.edithDesktop?.onDriveEvent) {
            window.edithDesktop.onDriveEvent((event) => {
                if (event.type === 'drive_mounted') {
                    setDriveStatus({
                        mounted: true,
                        drivePath: event.drive?.drivePath ?? null,
                        driveId: event.drive?.driveId ?? null,
                        dataRoot: event.drive?.dataRoot ?? null,
                    })
                    addToast('Edith Drive connected -- indexing started', 'success')
                    addNotification('Edith Drive connected', 'success')
                } else if (event.type === 'drive_unmounted') {
                    setDriveStatus({
                        mounted: false,
                        drivePath: null,
                        driveId: null,
                        dataRoot: null,
                    })
                    addToast('Edith Drive disconnected', 'warning')
                    addNotification('Edith Drive disconnected', 'warning')
                    // §SEC: Notify backend that drive was lost
                    fetch('/api/drive_lost', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: 'unmounted' }) }).catch(() => { })
                }
            })
        }
    }, [setDriveStatus, addToast])

    // §SEC: Revoke JWT token on window close (session cleanup)
    useEffect(() => {
        const cleanup = () => {
            const token = localStorage.getItem('edith_token')
            if (token) {
                navigator.sendBeacon('/api/auth/revoke', JSON.stringify({ token }))
                localStorage.removeItem('edith_token')
            }
        }
        window.addEventListener('beforeunload', cleanup)
        return () => window.removeEventListener('beforeunload', cleanup)
    }, [])

    // Drag and drop files
    const handleDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault()
        setDragOver(true)
    }, [])

    const handleDragLeave = useCallback(() => {
        setDragOver(false)
    }, [])

    const handleDrop = useCallback(async (e: React.DragEvent) => {
        e.preventDefault()
        setDragOver(false)
        const items = Array.from(e.dataTransfer.files)
        if (items.length > 0) {
            addToast(`Indexing ${items.length} file(s)...`, 'info')
            addNotification(`Indexing ${items.length} file(s)`, 'info')
            try {
                await fetch('/api/index/run', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ force: false }),
                })
                addToast('Indexing started', 'success')
            } catch {
                addToast('Failed to start indexing -- backend offline', 'error')
            }
        }
    }, [addToast])




    // Audit log overlay
    const [showAuditLog, setShowAuditLog] = useState(false)
    const [auditEntries, setAuditEntries] = useState<{ ts: number; method: string; url: string; status: number }[]>([])

    // §IMP-7.2: Keyboard shortcut help modal
    const [showShortcuts, setShowShortcuts] = useState(false)

    // §IMP-7.2: Listen for ⌘? to toggle shortcuts modal, ⌘A for Agent panel
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key === '/') {
                e.preventDefault()
                setShowShortcuts(prev => !prev)
            }
            // §AGENT: Cmd+A → jump to Agent panel (only if not typing)
            if ((e.metaKey || e.ctrlKey) && e.key === 'a' && !e.shiftKey) {
                const tag = (e.target as HTMLElement)?.tagName
                if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return
                e.preventDefault()
                startTransition(() => setActiveTab('agent'))
            }
        }
        window.addEventListener('keydown', handler)
        return () => window.removeEventListener('keydown', handler)
    }, [])

    // Citadel nervous system
    const spineState = useCitadelState()

    // §GHOST: Full-screen lockout when Soul drive is disconnected
    const soulDisconnected = driveStatus && driveStatus.mounted === false && driveStatus.drivePath !== null

    // Show setup wizard if not configured
    if (!setupComplete) {
        return <SetupWizard onComplete={() => setSetupComplete(true)} />
    }

    // First-run onboarding (after setup wizard)
    if (showOnboarding) {
        return (
            <Suspense fallback={<LoadingSkeleton />}>
                <OnboardingWizard onComplete={completeOnboarding} backendConnected={backendConnected} />
            </Suspense>
        )
    }

    // §GHOST: Ghost Protocol — Soul Disconnected Lockout
    if (soulDisconnected) {
        return (
            <div style={{
                position: 'fixed', inset: 0, zIndex: 99999,
                background: 'linear-gradient(135deg, #1a0000 0%, #330000 40%, #1a0000 100%)',
                display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center',
                fontFamily: 'Inter, system-ui, sans-serif',
            }}>
                <div style={{
                    width: 80, height: 80, borderRadius: '50%',
                    border: '3px solid #ef4444',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    animation: 'pulse 2s ease-in-out infinite',
                    marginBottom: 24,
                }}>
                    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2">
                        <path d="M18.36 6.64A9 9 0 0 1 20.77 12M6.16 6.16a9 9 0 0 1 12.68 0" />
                        <path d="M12 2v4M2 12h4M20 12h2" />
                        <circle cx="12" cy="12" r="1" fill="#ef4444" />
                    </svg>
                </div>
                <h1 style={{ color: '#ef4444', fontSize: 28, fontWeight: 700, margin: 0, letterSpacing: 2 }}>
                    SOUL DISCONNECTED
                </h1>
                <p style={{ color: '#991b1b', fontSize: 14, marginTop: 8, maxWidth: 320, textAlign: 'center' }}>
                    RAM purged. Reconnect your Soul drive to resume research.
                </p>
                <p style={{
                    color: '#7f1d1d', fontSize: 12, marginTop: 24,
                    animation: 'pulse 3s ease-in-out infinite',
                }}>
                    Waiting for drive...
                </p>
                <style>{`@keyframes pulse { 0%,100% { opacity: 0.6; } 50% { opacity: 1; } }`}</style>
            </div>
        )
    }


    return (
        <div
            className={`app-container app-container--spine spine-state--${spineState.bioState} ${dragOver ? 'drag-over' : ''} ${isMobile ? 'app-container--mobile' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            {/* Accessibility: skip to content */}
            <a className="skip-link" href="#main-content" tabIndex={0}>Skip to content</a>
            {/* First-visit keyboard shortcut hint */}
            {showShortcutHint && (
                <div style={{
                    position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)',
                    zIndex: 9990, display: 'flex', alignItems: 'center', gap: 12,
                    padding: '10px 20px', borderRadius: 12,
                    background: 'rgba(30,30,30,0.92)', backdropFilter: 'blur(20px)',
                    color: '#fff', fontSize: 12, fontWeight: 500, fontFamily: 'var(--font-sans)',
                    boxShadow: '0 8px 32px rgba(0,0,0,0.15)',
                    animation: 'toastSlideIn 0.4s cubic-bezier(0.32, 0.72, 0, 1)',
                }}>
                    <span>Pro tip: <kbd style={{ padding: '2px 6px', borderRadius: 4, background: 'rgba(255,255,255,0.15)', fontSize: 11 }}>⌘K</kbd> opens Command Palette · <kbd style={{ padding: '2px 6px', borderRadius: 4, background: 'rgba(255,255,255,0.15)', fontSize: 11 }}>⌘?</kbd> shows all shortcuts</span>
                    <button onClick={() => { setShowShortcutHint(false); try { localStorage.setItem('edith_shortcut_hint_dismissed', '1') } catch { } }}
                        style={{ background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: 6, color: '#fff', padding: '4px 10px', cursor: 'pointer', fontSize: 11 }}>Got it</button>
                </div>
            )}
            {/* Offline indicator */}
            <OfflineIndicator />
            {/* §RESILIENCE-UI: EventBus WebSocket toasts + floating overlay */}
            <EventBusToasts />
            <ResilienceOverlay />
            {dragOver && (
                <div className="drop-overlay">
                    <div className="drop-overlay__content">
                        <span className="drop-overlay__icon">+</span>
                        <span>Drop files to index</span>
                    </div>
                </div>
            )}

            <div className="workspace-tabs" style={{ justifyContent: 'flex-end', gap: 8, padding: '0 8px' }}>
                <div className={`spine-hw-pulse spine-hw-pulse--${spineState.hwState}`} title={`Bolt: ${spineState.throughputMbps.toFixed(0)} MB/s`}>
                    <div className="spine-hw-pulse__dot" />
                    <div className="spine-hw-pulse__tooltip">
                        {spineState.hwState === 'flow' ? `${spineState.throughputMbps.toFixed(0)} MB/s` :
                            spineState.hwState === 'dream' ? 'Dream Engine' :
                                spineState.hwState === 'disconnected' ? 'Bolt Offline' :
                                    'Idle'}
                    </div>
                </div>
                <button className={`spine-heal ${spineState.healing ? 'spine-heal--active' : ''}`} title="Self-Healing">
                    {spineState.healing ? 'H' : 'OK'}
                </button>
            </div>

            {/* Main column */}
            <div className="main-column">
                {/* Top Bar */}
                <div className="top-bar">
                    <div className="top-bar__left">
                        <span className="top-bar__logo">E</span>
                        <span className="top-bar__breadcrumb-sep">/</span>
                        <span className="top-bar__module">{NAV_TABS.find(t => t.id === activeTab)?.label || 'Edith'}</span>
                    </div>

                    <div className="top-bar__center">
                        <button className="cmd-k-trigger" onClick={() => setPaletteOpen(true)}>
                            <span className="cmd-k-icon">/</span>
                            <span className="cmd-k-text">Search</span>
                            <kbd className="cmd-k-kbd">⌘K</kbd>
                        </button>
                    </div>

                    <div className="top-bar__right">
                        <div className={`pill pill--connection ${backendConnected ? 'pill--ok' : 'pill--err'}`}>
                            <span className={`pulse-dot ${backendConnected ? 'pulse-dot--ok' : 'pulse-dot--err'}`} />
                            {backendConnected ? 'Connected' : (
                                <>
                                    Offline
                                    <button className="pill__retry" onClick={handleRetry} disabled={retrying}>
                                        {retrying ? '...' : 'retry'}
                                    </button>
                                </>
                            )}
                        </div>

                        <div className="pill pill--policy" title={selectedModel}>
                            {selectedModel}
                        </div>

                        <button className="notification-bell" onClick={() => setShowNotifications(!showNotifications)}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>
                            {unreadCount > 0 && <span className="notification-badge">{unreadCount}</span>}
                        </button>

                        {/* Theme selector */}
                        <div className="theme-selector">
                            <button className="theme-toggle-btn" onClick={() => setShowThemeMenu(!showThemeMenu)}
                                title={`Theme: ${currentTheme}`}>
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="5" /><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" /></svg>
                            </button>
                            {showThemeMenu && (
                                <div className="theme-menu">
                                    {THEME_OPTIONS.map(t => (
                                        <button key={t} className={`theme-menu__item ${currentTheme === t ? 'active' : ''}`}
                                            onClick={() => { setCurrentTheme(t); setTheme(t); setShowThemeMenu(false) }}>
                                            {t.charAt(0).toUpperCase() + t.slice(1)}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* §14.3: Notification panel */}
                {showNotifications && (
                    <div className="notification-panel">
                        <div className="notification-panel__header">
                            <h4>Notifications</h4>
                            <button onClick={() => {
                                setNotifications(prev => prev.map(n => ({ ...n, read: true })))
                            }}>Mark all read</button>
                        </div>
                        {notifications.length === 0 ? (
                            <div className="notification-panel__empty">No notifications</div>
                        ) : (
                            <div className="notification-panel__list">
                                {notifications.slice(0, 20).map(n => (
                                    <div key={n.id} className={`notification-item notification-item--${n.type} ${n.read ? 'read' : 'unread'}`}
                                        onClick={() => setNotifications(prev => prev.map(x => x.id === n.id ? { ...x, read: true } : x))}>
                                        <span className="notification-item__msg">{n.message}</span>
                                        <span className="notification-item__time">{new Date(n.timestamp).toLocaleTimeString()}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* Home and Chat tabs render full-width (they have their own internal layouts) */}
                {!backendConnected && (
                    <div className="offline-banner" role="alert" aria-live="assertive" style={{
                        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 9999,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12,
                        padding: '10px 20px',
                        background: 'linear-gradient(90deg, #dc2626, #b91c1c)',
                        color: '#fff', fontSize: 13, fontWeight: 600, letterSpacing: '0.02em',
                        animation: 'slideDown 0.3s ease-out',
                    }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#fca5a5', animation: 'pulse 2s infinite' }} />
                            Backend disconnected — features unavailable
                        </span>
                        <button onClick={handleRetry} disabled={retrying} style={{
                            padding: '4px 14px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.3)',
                            background: 'rgba(255,255,255,0.15)', color: '#fff', cursor: 'pointer', fontSize: 12,
                        }}>{retrying ? 'Reconnecting...' : 'Retry'}</button>
                    </div>
                )}
                <div className="triptych">
                    <PanelNav />
                    <div className="triptych__canvas">
                        <div className="triptych__content">
                            <Suspense fallback={<PanelSkeleton />}>
                                <TabContent tab={activeTab as TabId} />
                            </Suspense>
                        </div>
                    </div>
                    <SuggestionsBar />
                </div>

                {/* Winnie signature */}
                <div className="winnie-signature">— Winnie —</div>

                {/* Soul Gauge — permanent Bolt health breathing bar */}
                <Suspense fallback={null}>
                    <SoulGauge />
                </Suspense>

                {/* State Welding — M2↔M4 context preservation */}
                <Suspense fallback={null}>
                    <StateWelding />
                </Suspense>

                {/* Footer */}
                <div className="app-footer">
                    <IndexingBanner />
                    <div className="app-footer__metrics">
                        <button className="vault-badge" onClick={() => setShowAuditLog(!showAuditLog)} title="Toggle audit log">System</button>
                        <span className="footer-sep">|</span>
                        <span>Docs: {perfMetrics.indexSize}</span>
                        <span className="footer-sep">|</span>
                        <span>Latency: {perfMetrics.latency}ms</span>
                        <span className="footer-sep">|</span>
                        <span>Sync: {perfMetrics.lastSync ? new Date(perfMetrics.lastSync).toLocaleTimeString() : 'Never'}</span>
                    </div>
                </div>
            </div>

            {/* Audit Log Overlay */}
            {showAuditLog && (
                <div className="audit-log-overlay">
                    <div className="audit-log">
                        <div className="audit-log__header">
                            <span>Audit Log</span>
                            <button onClick={() => setShowAuditLog(false)}>Close</button>
                        </div>
                        <div className="audit-log__body">
                            {auditEntries.length === 0 ? (
                                <div className="audit-log__empty">No API calls logged yet. Interact with Edith to populate.</div>
                            ) : (
                                auditEntries.slice(-50).reverse().map((e, i) => (
                                    <div key={i} className="audit-log__entry">
                                        <span className="audit-log__ts">{new Date(e.ts).toLocaleTimeString()}</span>
                                        <span className={`audit-log__method audit-log__method--${e.method.toLowerCase()}`}>{e.method}</span>
                                        <span className="audit-log__url">{e.url}</span>
                                        <span className={`audit-log__status ${e.status >= 400 ? 'audit-log__status--err' : ''}`}>{e.status}</span>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Command palette */}
            <CommandPalette
                open={paletteOpen}
                onClose={() => setPaletteOpen(false)}
            />

            {/* §IMP-7.2: Keyboard shortcut help modal */}
            {showShortcuts && (
                <div className="audit-log-overlay" onClick={() => setShowShortcuts(false)}>
                    <div className="audit-log" onClick={e => e.stopPropagation()} style={{ maxWidth: 420 }}>
                        <div className="audit-log__header">
                            <span>Keyboard Shortcuts</span>
                            <button onClick={() => setShowShortcuts(false)}>Close</button>
                        </div>
                        <div className="audit-log__body" style={{ padding: '12px 16px' }}>
                            {[
                                ['⌘K', 'Command Palette'],
                                ['⌘/', 'Toggle shortcut help'],
                                ['⌘N', 'New conversation'],
                                ['⌘,', 'Open settings'],
                                ['⌘A', 'Open Agent panel'],
                                ['⌘1-9', 'Switch panels'],
                            ].map(([key, desc]) => (
                                <div key={key} style={{
                                    display: 'flex', justifyContent: 'space-between',
                                    padding: '6px 0', borderBottom: '1px solid var(--border-primary)',
                                    fontSize: 13,
                                }}>
                                    <kbd style={{
                                        background: 'var(--bg-tertiary)', padding: '2px 8px',
                                        borderRadius: 4, fontFamily: 'monospace', fontSize: 12,
                                        border: '1px solid var(--border-primary)',
                                    }}>{key}</kbd>
                                    <span style={{ color: 'var(--text-secondary)' }}>{desc}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

export default function App() {
    return (
        <ErrorBoundary>
            <ToastProvider>
                <AppInner />
            </ToastProvider>
        </ErrorBoundary>
    )
}
