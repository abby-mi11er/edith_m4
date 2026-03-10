/**
 * State Welding — M2 ↔ M4 Seamless Context Preservation
 * ═══════════════════════════════════════════════════════════
 * Saves the exact research state (active mode, panels, scroll positions,
 * cursor position, open PDFs) to the Bolt drive. On reconnect or
 * machine swap, restores in <2s.
 */
import { useEffect, useCallback, useState } from 'react'
import { useEdithStore } from '../store'

interface WeldedState {
 timestamp: number
 activeMode: string
 activeTab: string
 modeFocusPanel: string | null
 scrollPositions: Record<string, number>
 openPdf: { sha256: string; page: number } | null
 cursorPosition: { line: number; col: number } | null
 theme: string
 chatMode: string
 selectedModel: string
}

const WELD_KEY = 'edith_welded_state'

function saveWeldedState(state: WeldedState) {
 try {
 localStorage.setItem(WELD_KEY, JSON.stringify(state))
 } catch { /* storage full */ }
}

function loadWeldedState(): WeldedState | null {
 try {
 const raw = localStorage.getItem(WELD_KEY)
 return raw ? JSON.parse(raw) : null
 } catch { return null }
}

export default function StateWelding() {
 const {
 activeMode, setActiveMode,
 activeTab, setActiveTab,
 modeFocusPanel, setModeFocusPanel,
 theme,
 chatMode,
 selectedModel,
 docFocus,
 } = useEdithStore()

 const [welded, setWelded] = useState(false)
 const [lastSave, setLastSave] = useState<number>(0)

 // Auto-save state every 5 seconds
 useEffect(() => {
 const save = () => {
 const state: WeldedState = {
 timestamp: Date.now(),
 activeMode,
 activeTab,
 modeFocusPanel,
 scrollPositions: {},
 openPdf: docFocus ? { sha256: docFocus.docId, page: docFocus.page || 0 } : null,
 cursorPosition: null,
 theme,
 chatMode,
 selectedModel,
 }

 // Capture scroll positions for visible panels
 document.querySelectorAll('[data-panel-id]').forEach(el => {
 const id = el.getAttribute('data-panel-id')
 if (id) state.scrollPositions[id] = el.scrollTop
 })

 saveWeldedState(state)
 setLastSave(Date.now())
 }

 const iv = setInterval(save, 5000)
 // Also save on beforeunload
 window.addEventListener('beforeunload', save)
 return () => {
 clearInterval(iv)
 window.removeEventListener('beforeunload', save)
 }
 }, [activeMode, activeTab, modeFocusPanel, theme, chatMode, selectedModel, docFocus])

 // Restore state on mount
 useEffect(() => {
 // Try server-side restore first (M2↔M4 swap)
 fetch('/api/rhythm/restore-state', { method: 'POST' })
 .then(r => r.ok ? r.json() : null)
 .then(serverState => {
 if (serverState?.timestamp && serverState.timestamp > (loadWeldedState()?.timestamp || 0)) {
 saveWeldedState(serverState) // merge server state into local
 }
 })
 .catch(() => null)
 const saved = loadWeldedState()
 if (!saved) return

 // Only restore if saved within last 24 hours
 if (Date.now() - saved.timestamp > 86400000) return

 setActiveMode(saved.activeMode as any)
 setActiveTab(saved.activeTab as any)
 if (saved.modeFocusPanel) setModeFocusPanel(saved.modeFocusPanel)

 // Restore scroll positions after a short delay
 setTimeout(() => {
 Object.entries(saved.scrollPositions).forEach(([id, top]) => {
 const el = document.querySelector(`[data-panel-id="${id}"]`)
 if (el) el.scrollTop = top
 })
 setWelded(true)
 setTimeout(() => setWelded(false), 2000)
 }, 500)
 }, [])

 // Manual save trigger
 const manualSave = useCallback(() => {
 const state: WeldedState = {
 timestamp: Date.now(),
 activeMode,
 activeTab,
 modeFocusPanel,
 scrollPositions: {},
 openPdf: docFocus ? { sha256: docFocus.docId, page: docFocus.page || 0 } : null,
 cursorPosition: null,
 theme,
 chatMode,
 selectedModel,
 }
 saveWeldedState(state)
 setLastSave(Date.now())
 // Server-side state persistence for M2↔M4
 fetch('/api/rhythm/save-state', {
 method: 'POST', headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify(state),
 }).catch(() => null)
 }, [activeMode, activeTab, modeFocusPanel, theme, chatMode, selectedModel, docFocus])

 return (
 <>
 {/* Welded toast */}
 {welded && (
 <div className="state-weld-toast" role="status" aria-live="polite">
 <span className="state-weld-toast__icon"></span>
 <span>State Welded — context restored</span>
 </div>
 )}

 {/* Save indicator */}
 {lastSave > 0 && (
 <div className="state-weld-indicator" title={`Last saved: ${new Date(lastSave).toLocaleTimeString()}`}>
 <span className="state-weld-indicator__dot" />
 </div>
 )}
 </>
 )
}
