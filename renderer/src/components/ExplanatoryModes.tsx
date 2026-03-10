/**
 * Explanatory Modes — 3 Adaptive Mode Containers
 * ═══════════════════════════════════════════════════════
 * Research Mode: Library + OpenAlex + Graph (Living Library)
 * Analysis Mode: Forensic + Cockpit + CausalLab (Methodology Lab)
 * Synthesis Mode: Chat + Notes + Socratic (Adversarial Drafter)
 *
 * Each adapts to desktop (M4 rig) vs laptop (M2) layout.
 */
import { useState, useCallback, lazy, Suspense } from 'react'
import { useHardwareProfile } from '../hooks/useHardwareProfile'
import { PanelSkeleton } from './LaunchReadiness'
import type { IntentMode } from './ModeSwitcher'

// Lazy panel imports (re-use existing lazy chunks)
const LibraryPanel = lazy(() => import('../panels/LibraryPanel').then(m => ({ default: (m as any).LibraryPanel ?? (m as any).default })))
const GraphPanel = lazy(() => import('../panels/GraphPanel'))
const OpenAlexPanel = lazy(() => import('../panels/OpenAlexPanel'))
const MapPanel = lazy(() => import('../panels/MapPanel'))
const DatasetsPanel = lazy(() => import('../panels/DatasetsPanel'))
const InspectorPanel = lazy(() => import('../panels/InspectorPanel').then(m => ({ default: (m as any).InspectorPanel ?? (m as any).default })))

const ForensicWorkbenchPanel = lazy(() => import('../panels/ForensicWorkbenchPanel').then(m => ({ default: m.ForensicWorkbenchPanel ?? m.default })))
const CockpitView = lazy(() => import('./CockpitView'))
const CausalLabPanel = lazy(() => import('../panels/CausalLabPanel').then(m => ({ default: m.CausalLabPanel ?? m.default })))
const NeuralHudPanel = lazy(() => import('../panels/NeuralHudPanel').then(m => ({ default: m.NeuralHudPanel ?? m.default })))
const RunsPanel = lazy(() => import('../panels/RunsPanel'))
const DoctorPanel = lazy(() => import('../panels/DoctorPanel'))

const ChatPanel = lazy(() => import('../panels/ChatPanel').then(m => ({ default: (m as any).ChatPanel ?? (m as any).default })))
const NotesPanel = lazy(() => import('../panels/NotesPanel'))
const SocraticChamberPanel = lazy(() => import('../panels/SocraticChamberPanel').then(m => ({ default: m.SocraticChamberPanel ?? m.default })))
const CognitivePanel = lazy(() => import('../panels/CognitivePanel').then(m => ({ default: m.CognitivePanel ?? m.default })))

/* ── Shared sub-panel focus type ────────────────────────── */
type FocusPanel = string | null

/* ═══════════════════════════════════════════════════════════
 RESEARCH MODE — Living Library
 ═══════════════════════════════════════════════════════════ */
function ResearchMode({ focusPanel, onFocus }: { focusPanel: FocusPanel; onFocus: (p: string) => void }) {
 const hw = useHardwareProfile()
 const isDesktop = hw.screenClass === 'desktop'

 return (
 <div className={`mode-container mode--research ${isDesktop ? 'mode--desktop' : 'mode--laptop'}`}>
 {isDesktop ? (
 <>
 {/* Desktop: 3-column layout */}
 <div className="mode__pane mode__pane--left" onClick={() => onFocus('library')}>
 <div className="mode__pane-header">
 <span className="mode__pane-icon"></span>
 <span className="mode__pane-title">Vault</span>
 </div>
 <Suspense fallback={<PanelSkeleton />}>
 <LibraryPanel />
 </Suspense>
 </div>

 <div className="mode__pane mode__pane--center" onClick={() => onFocus('atlas')}>
 <div className="mode__pane-header">
 <span className="mode__pane-icon"></span>
 <span className="mode__pane-title">Knowledge Atlas</span>
 <div className="mode__pane-tabs">
 <button className={`mode__tab ${focusPanel !== 'map' ? 'mode__tab--active' : ''}`} onClick={(e) => { e.stopPropagation(); onFocus('atlas') }}>Atlas</button>
 <button className={`mode__tab ${focusPanel === 'map' ? 'mode__tab--active' : ''}`} onClick={(e) => { e.stopPropagation(); onFocus('map') }}>Map</button>
 </div>
 </div>
 <Suspense fallback={<PanelSkeleton />}>
 {focusPanel === 'map' ? <MapPanel /> : <GraphPanel />}
 </Suspense>
 </div>

 <div className="mode__pane mode__pane--right" onClick={() => onFocus('discover')}>
 <div className="mode__pane-header">
 <span className="mode__pane-icon"></span>
 <span className="mode__pane-title">Discover</span>
 <div className="mode__pane-tabs">
 <button className={`mode__tab ${focusPanel !== 'datasets' ? 'mode__tab--active' : ''}`} onClick={(e) => { e.stopPropagation(); onFocus('discover') }}>OpenAlex</button>
 <button className={`mode__tab ${focusPanel === 'datasets' ? 'mode__tab--active' : ''}`} onClick={(e) => { e.stopPropagation(); onFocus('datasets') }}>Datasets</button>
 </div>
 </div>
 <Suspense fallback={<PanelSkeleton />}>
 {focusPanel === 'datasets' ? <DatasetsPanel /> : <OpenAlexPanel />}
 </Suspense>
 </div>
 </>
 ) : (
 <>
 {/* Laptop: stacked search-peek layout */}
 <div className="mode__unified-search">
 <div className="mode__pane-header">
 <span className="mode__pane-icon"></span>
 <span className="mode__pane-title">Research — Living Library</span>
 </div>
 </div>

 <div className="mode__laptop-tabs">
 <button className={`mode__tab ${!focusPanel || focusPanel === 'library' ? 'mode__tab--active' : ''}`} onClick={() => onFocus('library')}> Vault</button>
 <button className={`mode__tab ${focusPanel === 'atlas' ? 'mode__tab--active' : ''}`} onClick={() => onFocus('atlas')}> Atlas</button>
 <button className={`mode__tab ${focusPanel === 'discover' ? 'mode__tab--active' : ''}`} onClick={() => onFocus('discover')}> Discover</button>
 <button className={`mode__tab ${focusPanel === 'map' ? 'mode__tab--active' : ''}`} onClick={() => onFocus('map')}> Map</button>
 <button className={`mode__tab ${focusPanel === 'datasets' ? 'mode__tab--active' : ''}`} onClick={() => onFocus('datasets')}> Data</button>
 </div>

 <div className="mode__laptop-content">
 <Suspense fallback={<PanelSkeleton />}>
 {focusPanel === 'atlas' ? <GraphPanel /> :
 focusPanel === 'discover' ? <OpenAlexPanel /> :
 focusPanel === 'map' ? <MapPanel /> :
 focusPanel === 'datasets' ? <DatasetsPanel /> :
 <LibraryPanel />}
 </Suspense>
 </div>

 {/* Atlas minimap: hover-triggered on laptop */}
 {focusPanel !== 'atlas' && (
 <div className="mode__minimap" onClick={() => onFocus('atlas')} title="Open Knowledge Atlas">
 <span className="mode__minimap-label"> Atlas</span>
 </div>
 )}
 </>
 )}
 </div>
 )
}

/* ═══════════════════════════════════════════════════════════
 ANALYSIS MODE — Methodology Lab
 ═══════════════════════════════════════════════════════════ */
function AnalysisMode({ focusPanel, onFocus }: { focusPanel: FocusPanel; onFocus: (p: string) => void }) {
 const hw = useHardwareProfile()
 const isDesktop = hw.screenClass === 'desktop'

 return (
 <div className={`mode-container mode--analysis ${isDesktop ? 'mode--desktop' : 'mode--laptop'}`}>
 {isDesktop ? (
 <>
 {/* Desktop: Forensic Lab + Cockpit + HUD sidebar */}
 <div className="mode__pane mode__pane--left" onClick={() => onFocus('forensic')}>
 <div className="mode__pane-header">
 <span className="mode__pane-icon"></span>
 <span className="mode__pane-title">Forensic Workbench</span>
 </div>
 <Suspense fallback={<PanelSkeleton />}>
 <ForensicWorkbenchPanel />
 </Suspense>
 </div>

 <div className="mode__pane mode__pane--center" onClick={() => onFocus('cockpit')}>
 <div className="mode__pane-header">
 <span className="mode__pane-icon"></span>
 <span className="mode__pane-title">Cockpit</span>
 <div className="mode__pane-tabs">
 <button className={`mode__tab ${focusPanel !== 'causal' ? 'mode__tab--active' : ''}`} onClick={(e) => { e.stopPropagation(); onFocus('cockpit') }}>Estimators</button>
 <button className={`mode__tab ${focusPanel === 'causal' ? 'mode__tab--active' : ''}`} onClick={(e) => { e.stopPropagation(); onFocus('causal') }}>Causal Lab</button>
 </div>
 </div>
 <Suspense fallback={<PanelSkeleton />}>
 {focusPanel === 'causal' ? <CausalLabPanel /> : <CockpitView />}
 </Suspense>
 {/* Causal Ray beam */}
 <div className="causal-ray" aria-hidden="true" />
 </div>

 <div className="mode__pane mode__pane--right-narrow">
 <div className="mode__pane-header">
 <span className="mode__pane-icon"></span>
 <span className="mode__pane-title">Neural HUD</span>
 </div>
 <Suspense fallback={<PanelSkeleton />}>
 <NeuralHudPanel />
 </Suspense>
 </div>
 </>
 ) : (
 <>
 {/* Laptop: Cockpit primary with overlays */}
 <div className="mode__unified-search">
 <div className="mode__pane-header">
 <span className="mode__pane-icon"></span>
 <span className="mode__pane-title">Analysis — Methodology Lab</span>
 </div>
 </div>

 <div className="mode__laptop-tabs">
 <button className={`mode__tab ${!focusPanel || focusPanel === 'cockpit' ? 'mode__tab--active' : ''}`} onClick={() => onFocus('cockpit')}> Cockpit</button>
 <button className={`mode__tab ${focusPanel === 'forensic' ? 'mode__tab--active' : ''}`} onClick={() => onFocus('forensic')}> Forensic</button>
 <button className={`mode__tab ${focusPanel === 'causal' ? 'mode__tab--active' : ''}`} onClick={() => onFocus('causal')}> Causal</button>
 <button className={`mode__tab ${focusPanel === 'hud' ? 'mode__tab--active' : ''}`} onClick={() => onFocus('hud')}> HUD</button>
 <button className={`mode__tab ${focusPanel === 'runs' ? 'mode__tab--active' : ''}`} onClick={() => onFocus('runs')}> Runs</button>
 <button className={`mode__tab ${focusPanel === 'doctor' ? 'mode__tab--active' : ''}`} onClick={() => onFocus('doctor')}> Doctor</button>
 </div>

 <div className="mode__laptop-content">
 <Suspense fallback={<PanelSkeleton />}>
 {focusPanel === 'forensic' ? <ForensicWorkbenchPanel /> :
 focusPanel === 'causal' ? <CausalLabPanel /> :
 focusPanel === 'hud' ? <NeuralHudPanel /> :
 focusPanel === 'runs' ? <RunsPanel /> :
 focusPanel === 'doctor' ? <DoctorPanel /> :
 <CockpitView />}
 </Suspense>
 </div>

 {/* HUD collapsed to status ring on laptop */}
 {focusPanel !== 'hud' && (
 <div className="mode__hud-ring" onClick={() => onFocus('hud')} title="Neural HUD">
 <span className="mode__hud-ring-dot" />
 </div>
 )}
 </>
 )}
 </div>
 )
}

/* ═══════════════════════════════════════════════════════════
 SYNTHESIS MODE — Adversarial Drafter
 ═══════════════════════════════════════════════════════════ */
function SynthesisMode({ focusPanel, onFocus }: { focusPanel: FocusPanel; onFocus: (p: string) => void }) {
 const hw = useHardwareProfile()
 const isDesktop = hw.screenClass === 'desktop'
 const [socraticPulse, setSocraticPulse] = useState<'idle' | 'flow' | 'contradiction'>('idle')

 return (
 <div className={`mode-container mode--synthesis ${isDesktop ? 'mode--desktop' : 'mode--laptop'} socratic-pulse--${socraticPulse}`}>
 {isDesktop ? (
 <>
 {/* Desktop: Notes (60%) + Chat (40%) */}
 <div className="mode__pane mode__pane--wide" onClick={() => onFocus('notes')}>
 <div className="mode__pane-header">
 <span className="mode__pane-icon"></span>
 <span className="mode__pane-title">Draft</span>
 </div>
 <Suspense fallback={<PanelSkeleton />}>
 <NotesPanel />
 </Suspense>
 </div>

 <div className="mode__pane mode__pane--chat" onClick={() => onFocus('chat')}>
 <div className="mode__pane-header">
 <span className="mode__pane-icon"></span>
 <span className="mode__pane-title">Winnie</span>
 </div>
 <Suspense fallback={<PanelSkeleton />}>
 <ChatPanel />
 </Suspense>
 </div>

 {/* Socratic sages strip */}
 <div className="mode__socratic-strip">
 <div className="mode__pane-header">
 <span className="mode__pane-icon"></span>
 <span className="mode__pane-title">Sages</span>
 </div>
 <Suspense fallback={<PanelSkeleton />}>
 <SocraticChamberPanel />
 </Suspense>
 </div>
 </>
 ) : (
 <>
 {/* Laptop: Chat/Notes hybrid with Socratic pulse border */}
 <div className="mode__unified-search">
 <div className="mode__pane-header">
 <span className="mode__pane-icon"></span>
 <span className="mode__pane-title">Synthesis — Adversarial Drafter</span>
 </div>
 </div>

 <div className="mode__laptop-tabs">
 <button className={`mode__tab ${!focusPanel || focusPanel === 'notes' ? 'mode__tab--active' : ''}`} onClick={() => onFocus('notes')}> Draft</button>
 <button className={`mode__tab ${focusPanel === 'chat' ? 'mode__tab--active' : ''}`} onClick={() => onFocus('chat')}> Winnie</button>
 <button className={`mode__tab ${focusPanel === 'socratic' ? 'mode__tab--active' : ''}`} onClick={() => onFocus('socratic')}> Sages</button>
 <button className={`mode__tab ${focusPanel === 'cognitive' ? 'mode__tab--active' : ''}`} onClick={() => onFocus('cognitive')}> Cognitive</button>
 </div>

 <div className="mode__laptop-content">
 <Suspense fallback={<PanelSkeleton />}>
 {focusPanel === 'chat' ? <ChatPanel /> :
 focusPanel === 'socratic' ? <SocraticChamberPanel /> :
 focusPanel === 'cognitive' ? <CognitivePanel /> :
 <NotesPanel />}
 </Suspense>
 </div>

 {/* Socratic pulse border — thin bioluminescent border */}
 <div className={`socratic-border socratic-border--${socraticPulse}`} aria-hidden="true" />
 </>
 )}
 </div>
 )
}

/* ═══════════════════════════════════════════════════════════
 MAIN MODE ROUTER
 ═══════════════════════════════════════════════════════════ */
export default function ExplanatoryModeRouter({ activeMode }: { activeMode: IntentMode }) {
 const [focusPanel, setFocusPanel] = useState<FocusPanel>(null)

 const handleFocus = useCallback((p: string) => {
 setFocusPanel(prev => prev === p ? null : p)
 }, [])

 switch (activeMode) {
 case 'research':
 return <ResearchMode focusPanel={focusPanel} onFocus={handleFocus} />
 case 'analysis':
 return <AnalysisMode focusPanel={focusPanel} onFocus={handleFocus} />
 case 'synthesis':
 return <SynthesisMode focusPanel={focusPanel} onFocus={handleFocus} />
 }
}

export { ResearchMode, AnalysisMode, SynthesisMode }
