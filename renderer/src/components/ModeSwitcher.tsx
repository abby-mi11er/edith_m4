/**
 * Mode Switcher — 3 Explanatory Intent Mode Selector
 * ═══════════════════════════════════════════════════════
 * Replaces workspace-tabs when mode view is active.
 * Shows Research , Analysis , Synthesis buttons
 * plus a "Classic View" toggle.
 */
import { useCallback } from 'react'
import { ActionButton } from '../components/ActionComponents'
import { useHardwareProfile } from '../hooks/useHardwareProfile'

export type IntentMode = 'research' | 'analysis' | 'synthesis'

interface Props {
 activeMode: IntentMode
 onModeChange: (mode: IntentMode) => void
 onClassicToggle: () => void
 focusPanel: string | null
}

const MODE_CONFIG: { id: IntentMode; label: string; icon: string; desc: string; panels: string[] }[] = [
 {
 id: 'research', label: 'Research', icon: '',
 desc: 'Living Library',
 panels: ['Library', 'Atlas', 'Discover', 'Map', 'Datasets', 'Inspector'],
 },
 {
 id: 'analysis', label: 'Analysis', icon: '',
 desc: 'Methodology Lab',
 panels: ['Forensic', 'Cockpit', 'Causal Lab', 'HUD', 'Runs', 'Doctor'],
 },
 {
 id: 'synthesis', label: 'Synthesis', icon: '',
 desc: 'Adversarial Drafter',
 panels: ['Chat', 'Notes', 'Socratic', 'Cognitive'],
 },
]

export default function ModeSwitcher({ activeMode, onModeChange, onClassicToggle, focusPanel }: Props) {
 const hw = useHardwareProfile()

 return (
 <div className="mode-switcher" role="navigation" aria-label="Intent Mode Selector">
 {/* Mode buttons */}
 <div className="mode-switcher__modes">
 {MODE_CONFIG.map(m => (
 <button
 key={m.id}
 className={`mode-switcher__btn ${activeMode === m.id ? 'mode-switcher__btn--active' : ''}`}
 onClick={() => onModeChange(m.id)}
 aria-pressed={activeMode === m.id}
 aria-label={`${m.label} Mode: ${m.desc}`}
 >
 <span className="mode-switcher__icon">{m.icon}</span>
 <div className="mode-switcher__text">
 <span className="mode-switcher__label">{m.label}</span>
 <kbd className="mode-switcher__kbd">{m.id === 'research' ? '⌘1' : m.id === 'analysis' ? '⌘2' : '⌘3'}</kbd>
 <span className="mode-switcher__desc">{m.desc}</span>
 </div>
 </button>
 ))}
 </div>

 {/* Active sub-panel chips */}
 <div className="mode-switcher__chips">
 {MODE_CONFIG.find(m => m.id === activeMode)?.panels.map(p => (
 <span
 key={p}
 className={`mode-switcher__chip ${focusPanel === p.toLowerCase() ? 'mode-switcher__chip--active' : ''}`}
 >
 {p}
 </span>
 ))}
 </div>

 {/* Right: hardware info + classic toggle */}
 <div className="mode-switcher__right">
 <span className="mode-switcher__hw">
 {hw.screenClass === 'desktop' ? ' Desktop' : ' Laptop'}
 {hw.batteryMode && ' · '}
 </span>
 <button className="mode-switcher__classic" onClick={() => { onClassicToggle(); fetch('/api/focus/disengage', { method: 'POST' }).catch(() => null) }}>⊞ Classic</button>
 </div>
 </div>
 )
}

export { MODE_CONFIG }
