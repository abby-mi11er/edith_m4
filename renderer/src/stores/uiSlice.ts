/**
 * UI Slice — tabs, toasts, command palette, cross-panel state
 */
import { StateCreator } from 'zustand'
import type { Selection, GraphFilter, DocFocus, ToastMessage, DriveStatus } from './types'

type TabId = string  // Accepts both legacy ('atlas','doctor') and new ('library','system') IDs

const emptySelection: Selection = {
    type: null, id: null, title: null, content: null, metadata: {}
}

export interface UISlice {
    // Selection (cross-panel)
    selection: Selection
    setSelection: (sel: Selection) => void
    clearSelection: () => void
    selectNode: (id: string, type: string, title?: string) => void

    // Active query (cross-panel filter)
    activeQuery: string
    setActiveQuery: (q: string) => void

    // Graph filter
    graphFilter: GraphFilter
    setGraphFilter: (f: Partial<GraphFilter>) => void

    // Document focus
    docFocus: DocFocus | null
    focusDocument: (docId: string, page?: number) => void
    clearDocFocus: () => void

    // Tab navigation
    activeTab: TabId
    setActiveTab: (tab: TabId) => void

    // Command palette
    commandPaletteOpen: boolean
    setCommandPaletteOpen: (open: boolean) => void

    // Toast notifications
    toasts: ToastMessage[]
    addToast: (type: ToastMessage['type'], message: string) => void
    dismissToast: (id: string) => void

    // Backend status
    backendConnected: boolean
    setBackendConnected: (connected: boolean) => void

    // Setup
    setupComplete: boolean
    setSetupComplete: (done: boolean) => void

    // Drive status
    driveStatus: DriveStatus
    setDriveStatus: (ds: DriveStatus) => void
}

export const createUISlice: StateCreator<UISlice> = (set) => ({
    selection: emptySelection,
    setSelection: (sel) => set({ selection: sel }),
    clearSelection: () => set({ selection: emptySelection }),
    selectNode: (id, type, title) => set({
        selection: {
            type: type as Selection['type'],
            id,
            title: title ?? id,
            content: null,
            metadata: {},
        }
    }),

    activeQuery: '',
    setActiveQuery: (q) => set({ activeQuery: q }),

    graphFilter: {},
    setGraphFilter: (f) => set((s) => ({ graphFilter: { ...s.graphFilter, ...f } })),

    docFocus: null,
    focusDocument: (docId, page) => set({ docFocus: { docId, page } }),
    clearDocFocus: () => set({ docFocus: null }),

    activeTab: 'chat',
    setActiveTab: (tab) => {
        const ALIASES: Record<string, string> = {
            home: 'chat', notes: 'chat', missions: 'chat',
            discover: 'library', atlas: 'library', map: 'library', datasets: 'library',
            socratic: 'analysis', forensic: 'analysis', causal: 'analysis',
            oracle: 'analysis', cockpit: 'analysis', cognitive: 'analysis',
            doctor: 'system', hud: 'system', runs: 'system', tools: 'system',
            devops: 'system', rhythm: 'system',
        }
        set({ activeTab: ALIASES[tab] || tab })
    },

    commandPaletteOpen: false,
    setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),

    toasts: [],
    addToast: (type, message) => {
        const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        set((s) => ({ toasts: [...s.toasts.slice(-4), { id, type, message, timestamp: Date.now() }] }))
        setTimeout(() => {
            set((s) => ({ toasts: s.toasts.filter(t => t.id !== id) }))
        }, 5000)
    },
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter(t => t.id !== id) })),

    backendConnected: false,
    setBackendConnected: (connected) => set({ backendConnected: connected }),

    setupComplete: true,
    setSetupComplete: (done) => set({ setupComplete: done }),

    driveStatus: { mounted: false, drivePath: null, driveId: null, dataRoot: null },
    setDriveStatus: (ds) => set({ driveStatus: ds }),
})
