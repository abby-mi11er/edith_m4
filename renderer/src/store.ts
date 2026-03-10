import { create } from 'zustand'
import type { ChatSlice } from './stores/chatSlice'
import type { ThreadSlice } from './stores/threadSlice'
import type { UISlice } from './stores/uiSlice'
import type { SettingsSlice } from './stores/settingsSlice'

export interface ToastMessage {
    id: string
    type: 'error' | 'warning' | 'info' | 'success'
    message: string
    timestamp: number
}

export interface Selection {
    type: 'document' | 'node' | 'citation' | 'workflow-node' | null
    id: string | null
    title: string | null
    content: string | null
    metadata: Record<string, unknown>
}

export interface Source {
    title: string
    uri: string
    snippet: string
    source_type: string
    rel_path: string
    file_name: string
    sha256: string
    chunk: number
    page: number | null
    section_heading: string
    tier: string | null
    doc_type: string | null
    author: string | null
    year: string | null
    score: number
    vector_score: number | null
    bm25_score: number | null
    academic_topic: string | null
}

export interface ChatMessage {
    id: string
    role: 'user' | 'assistant'
    content: string
    citations?: string[]
    sources?: Source[]
    timestamp: number
    // Explainability metadata
    usedModel?: string
    sourceCount?: number
    policyMode?: string
    citationCoverage?: number
    noEvidence?: boolean
    recoverySuggestions?: { keywords: string[]; message: string }
    auditStatus?: 'clean' | 'failed' | 'skipped' | 'unavailable'
    retrievalConfidence?: 'high' | 'moderate' | 'low' | 'none'
    answerLength?: 'brief' | 'standard' | 'exhaustive'
    template?: string
    pinned?: boolean
    confidence?: { confidence: number; level: string; sources_used: number; sources_cited: number; grounded: boolean }
    methodSuggestion?: { treatment: string; outcome: string; suggestions: { method: string; reason: string; stata: string }[] } | null
}

export interface GraphFilter {
    topic?: string
    timeRange?: [number, number]
    type?: string
}

export interface DocFocus {
    docId: string
    page?: number
}

export interface DriveStatus {
    mounted: boolean
    drivePath: string | null
    driveId: string | null
    dataRoot: string | null
}

type Theme = 'dark' | 'light' | 'solarized' | 'nord' | 'high-contrast'

// Thread management
interface ResearchThread {
    id: string
    name: string
    subfield: string
    messages: ChatMessage[]
    createdAt: number
    updatedAt: number
}

// Streaming stage state
type StreamingStage = 'idle' | 'routing' | 'retrieving' | 'grounding' | 'synthesizing' | 'correcting'

interface EdithStore {
    // ---- Selection (cross-panel) ----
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

    // ---- Chat ----
    messages: ChatMessage[]
    isLoading: boolean
    addMessage: (msg: ChatMessage) => void
    updateMessage: (id: string, fields: Partial<ChatMessage>) => void
    setLoading: (loading: boolean) => void
    clearMessages: () => void

    // ---- Pinned sources (Inspector multi-select) ----
    pinnedSources: Source[]
    addPinnedSource: (s: Source) => void
    removePinnedSource: (sha: string) => void
    clearPinned: () => void

    // ---- UI mode ----
    activeTab: string
    setActiveTab: (tab: string) => void

    // ---- Explanatory Intent Modes ----
    activeMode: 'research' | 'analysis' | 'synthesis' | 'classic'
    setActiveMode: (mode: EdithStore['activeMode']) => void
    modeFocusPanel: string | null
    setModeFocusPanel: (panel: string | null) => void

    // ---- Source policy ----
    sourcePolicy: 'files_only' | 'web_only' | 'files_web'
    setSourcePolicy: (p: EdithStore['sourcePolicy']) => void
    chatMode: 'grounded' | 'general'
    setChatMode: (m: EdithStore['chatMode']) => void

    // ---- Theme ----
    theme: Theme
    setTheme: (t: Theme) => void
    toggleTheme: () => void

    // ---- Backend status ----
    backendConnected: boolean
    setBackendConnected: (connected: boolean) => void

    // ---- Setup ----
    setupComplete: boolean
    setSetupComplete: (done: boolean) => void

    // ---- Drive status ----
    driveStatus: DriveStatus
    setDriveStatus: (ds: DriveStatus) => void

    // ---- Toast notifications ----
    toasts: ToastMessage[]
    addToast: (type: ToastMessage['type'], message: string) => void
    dismissToast: (id: string) => void

    // §4.0: Answer controls
    answerLength: 'brief' | 'standard' | 'exhaustive'
    setAnswerLength: (l: EdithStore['answerLength']) => void
    answerTemplate: string
    setAnswerTemplate: (t: string) => void

    // §4.1: Model selector
    selectedModel: string
    setSelectedModel: (m: string) => void



    // Thread management
    threads: ResearchThread[]
    activeThreadId: string | null
    createThread: (name: string, subfield?: string) => void
    switchThread: (id: string) => void
    renameThread: (id: string, name: string) => void
    deleteThread: (id: string) => void
    updateThreadSubfield: (id: string, subfield: string) => void

    // Streaming stage (Logic-Trace)
    streamingStage: StreamingStage
    setStreamingStage: (stage: StreamingStage) => void
    stageLog: string[]
    addStageLog: (entry: string) => void
    clearStageLog: () => void

    // Verify / Double-Check mode
    verifyMode: boolean
    setVerifyMode: (v: boolean) => void

    // §INTER-PANEL DRAG: State-Welding payload
    dragPayload: DragPayload | null
    setDragPayload: (p: DragPayload | null) => void
    clearDragPayload: () => void

    // §SESSION: Save/Resume research sessions
    savedSessions: ResearchSession[]
    saveSession: (name: string) => void
    restoreSession: (id: string) => void
    deleteSavedSession: (id: string) => void

    // §ANNOTATIONS: Document annotations
    annotations: Annotation[]
    addAnnotation: (a: Omit<Annotation, 'id' | 'created'>) => void
    removeAnnotation: (id: string) => void
    getAnnotationsForDoc: (sha256: string) => Annotation[]

    // §TIMELINE: Research activity log
    activityLog: ActivityEvent[]
    logActivity: (type: ActivityEvent['type'], detail: string, docSha?: string) => void

    // §COURSE: Course builder state
    activeCourse: CourseData | null
    setActiveCourse: (course: CourseData | null) => void
    clearCourse: () => void
    courseProgress: Record<string, boolean>
    markReadingComplete: (readingId: string) => void
    courseLoading: boolean
    setCourseLoading: (loading: boolean) => void
}

// Inter-panel drag-and-drop payload
export interface DragPayload {
    docId: string
    sha256: string
    title: string
    author?: string
    year?: string
    topic?: string
    method?: string
    country?: string
    sourcePanel: string  // which panel initiated the drag
}

// §SESSION: Full mission state snapshot
export interface ResearchSession {
    id: string
    name: string
    created: string
    activeTab: string
    chatMode: string
    sourcePolicy: string
    answerLength: string
    answerTemplate: string
    missionFilters?: { method?: string; topic?: string; country?: string; dataset?: string }
    selectedDocSha?: string
}

// §ANNOTATIONS: Highlight + note on a document
export interface Annotation {
    id: string
    sha256: string           // document hash
    text: string             // highlighted text
    note: string             // user's annotation
    page?: number
    color: string            // highlight color
    created: string          // ISO timestamp
}

// §TIMELINE: Research activity event
export interface ActivityEvent {
    id: string
    type: 'paper_read' | 'note_taken' | 'flashcard_created' | 'mission_launched' | 'annotation_added' | 'export' | 'search'
    detail: string
    docSha?: string
    timestamp: string        // ISO timestamp
}

// §COURSE: Course data types
export interface CourseReading {
    id: string
    author: string
    title: string
    year?: number
    type: 'required' | 'recommended'
    source?: string | null
    chapter?: string | null
    notes?: string | null
    matched?: boolean
    sha256?: string | null
    library_title?: string | null
}

export interface CourseWeek {
    week: number
    title: string
    topics: string[]
    readings: CourseReading[]
}

export interface CourseAssignment {
    title: string
    due_week: number
    type: string
    description: string
}

export interface CourseData {
    course_title: string
    instructor?: string | null
    term?: string | null
    institution?: string | null
    description?: string
    weeks: CourseWeek[]
    assignments?: CourseAssignment[]
    policies?: string | null
    _total_readings?: number
    _total_weeks?: number
    _matched_readings?: number
    _unmatched_readings?: number
}


const emptySelection: Selection = {
    type: null, id: null, title: null, content: null, metadata: {}
}

// ---- Chat persistence ----
const CHAT_STORAGE_KEY = 'edith_chat_history'

function loadPersistedMessages(): ChatMessage[] {
    try {
        const raw = localStorage.getItem(CHAT_STORAGE_KEY)
        if (raw) return JSON.parse(raw)
    } catch { /* ignore */ }
    return []
}

function persistMessages(messages: ChatMessage[]) {
    try {
        // Keep last 200 messages to avoid localStorage bloat
        const trimmed = messages.slice(-200)
        localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(trimmed))
    } catch { /* ignore */ }
}

// ---- Theme persistence ----
const VALID_THEMES: Theme[] = ['dark', 'light', 'solarized', 'nord', 'high-contrast']
function loadTheme(): Theme {
    try {
        const saved = localStorage.getItem('edith_theme') as Theme
        if (saved && VALID_THEMES.includes(saved)) return saved
    } catch { /* ignore */ }
    return 'light'
}

export const useEdithStore = create<EdithStore>((set) => ({
    // Selection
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

    // Active query
    activeQuery: '',
    setActiveQuery: (q) => set({ activeQuery: q }),

    // Graph filter
    graphFilter: {},
    setGraphFilter: (f) => set((s) => ({ graphFilter: { ...s.graphFilter, ...f } })),

    // Document focus
    docFocus: null,
    focusDocument: (docId, page) => set({ docFocus: { docId, page } }),
    clearDocFocus: () => set({ docFocus: null }),

    // Chat (load from localStorage)
    messages: loadPersistedMessages(),
    isLoading: false,
    addMessage: (msg) => set((s) => {
        const updated = [...s.messages, msg]
        persistMessages(updated)
        return { messages: updated }
    }),
    updateMessage: (id, fields) => set((s) => {
        const updated = s.messages.map(m => m.id === id ? { ...m, ...fields } : m)
        persistMessages(updated)
        return { messages: updated }
    }),
    setLoading: (loading) => set({ isLoading: loading }),
    clearMessages: () => {
        persistMessages([])
        set({ messages: [] })
    },

    // Pinned sources (Inspector multi-select)
    pinnedSources: [],
    addPinnedSource: (s) => set((st) => {
        if (st.pinnedSources.some(p => p.sha256 === s.sha256 && p.chunk === s.chunk)) return st
        return { pinnedSources: [...st.pinnedSources, s] }
    }),
    removePinnedSource: (sha) => set((st) => ({
        pinnedSources: st.pinnedSources.filter(p => p.sha256 !== sha)
    })),
    clearPinned: () => set({ pinnedSources: [] }),

    // UI
    activeTab: 'chat',
    setActiveTab: (tab) => {
        /* Store the exact tab/tool ID — App.tsx PANEL_MAP resolves each
           ID to the correct panel component.  Old NavRail aliasing removed
           so PanelNav dropdown items navigate to specific tools. */
        set({ activeTab: tab })
    },

    // Explanatory Intent Modes
    activeMode: (() => {
        try { return (localStorage.getItem('edith_active_mode') as any) || 'classic' } catch { return 'classic' }
    })() as EdithStore['activeMode'],
    setActiveMode: (mode) => {
        try { localStorage.setItem('edith_active_mode', mode) } catch { }
        set({ activeMode: mode })
    },
    modeFocusPanel: null,
    setModeFocusPanel: (panel) => set({ modeFocusPanel: panel }),

    // Source policy
    sourcePolicy: 'files_only',
    setSourcePolicy: (p) => set({ sourcePolicy: p }),
    chatMode: 'grounded',
    setChatMode: (m) => set({ chatMode: m }),

    // Theme
    theme: loadTheme(),
    setTheme: (t) => {
        localStorage.setItem('edith_theme', t)
        document.documentElement.setAttribute('data-theme', t)
        set({ theme: t })
    },
    toggleTheme: () => set((s) => {
        const order: Theme[] = ['light', 'dark', 'solarized', 'nord', 'high-contrast']
        const idx = order.indexOf(s.theme)
        const next = order[(idx + 1) % order.length]
        localStorage.setItem('edith_theme', next)
        document.documentElement.setAttribute('data-theme', next)
        return { theme: next }
    }),

    // Backend
    backendConnected: false,
    setBackendConnected: (connected) => set({ backendConnected: connected }),

    // Setup
    setupComplete: true,
    setSetupComplete: (done) => set({ setupComplete: done }),

    // Drive
    driveStatus: { mounted: false, drivePath: null, driveId: null, dataRoot: null },
    setDriveStatus: (ds) => set({ driveStatus: ds }),

    // Toast notifications — replaces silent catch {} blocks
    toasts: [],
    addToast: (type, message) => {
        const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        set((s) => ({ toasts: [...s.toasts.slice(-4), { id, type, message, timestamp: Date.now() }] }))
        // Auto-dismiss after 5 seconds
        setTimeout(() => {
            set((s) => ({ toasts: s.toasts.filter(t => t.id !== id) }))
        }, 5000)
    },
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter(t => t.id !== id) })),

    // §4.0: Answer controls
    answerLength: 'standard',
    setAnswerLength: (l) => set({ answerLength: l }),
    answerTemplate: 'default',
    setAnswerTemplate: (t) => set({ answerTemplate: t }),

    // §4.1: Model selector
    selectedModel: 'gemini-2.5-flash',
    setSelectedModel: (m) => set({ selectedModel: m }),



    // Thread management
    threads: (() => {
        try {
            const raw = localStorage.getItem('edith_threads')
            return raw ? JSON.parse(raw) : []
        } catch { return [] }
    })(),
    activeThreadId: localStorage.getItem('edith_active_thread') || null,
    createThread: (name, subfield = 'General') => set((s) => {
        const thread: ResearchThread = {
            id: `thread-${Date.now()}`,
            name,
            subfield,
            messages: [],
            createdAt: Date.now(),
            updatedAt: Date.now(),
        }
        const threads = [...s.threads, thread]
        localStorage.setItem('edith_threads', JSON.stringify(threads))
        localStorage.setItem('edith_active_thread', thread.id)
        persistMessages([])
        return { threads, activeThreadId: thread.id, messages: [] }
    }),
    switchThread: (id) => set((s) => {
        // Save current thread messages
        const updated = s.threads.map(t =>
            t.id === s.activeThreadId ? { ...t, messages: s.messages, updatedAt: Date.now() } : t
        )
        const target = updated.find(t => t.id === id)
        if (!target) return s
        localStorage.setItem('edith_threads', JSON.stringify(updated))
        localStorage.setItem('edith_active_thread', id)
        persistMessages(target.messages)
        return { threads: updated, activeThreadId: id, messages: target.messages }
    }),
    renameThread: (id, name) => set((s) => {
        const threads = s.threads.map(t => t.id === id ? { ...t, name } : t)
        localStorage.setItem('edith_threads', JSON.stringify(threads))
        return { threads }
    }),
    deleteThread: (id) => set((s) => {
        const threads = s.threads.filter(t => t.id !== id)
        localStorage.setItem('edith_threads', JSON.stringify(threads))
        const newActive = s.activeThreadId === id ? (threads[0]?.id || null) : s.activeThreadId
        if (newActive) localStorage.setItem('edith_active_thread', newActive)
        const newMsgs = newActive ? (threads.find(t => t.id === newActive)?.messages || []) : []
        persistMessages(newMsgs)
        return { threads, activeThreadId: newActive, messages: newMsgs }
    }),
    updateThreadSubfield: (id, subfield) => set((s) => {
        const threads = s.threads.map(t => t.id === id ? { ...t, subfield } : t)
        localStorage.setItem('edith_threads', JSON.stringify(threads))
        return { threads }
    }),

    // Streaming stage
    streamingStage: 'idle' as StreamingStage,
    setStreamingStage: (stage) => set({ streamingStage: stage }),
    stageLog: [],
    addStageLog: (entry) => set((s) => ({ stageLog: [...s.stageLog.slice(-20), entry] })),
    clearStageLog: () => set({ stageLog: [] }),

    // Verify mode
    verifyMode: false,
    setVerifyMode: (v) => set({ verifyMode: v }),

    // §INTER-PANEL DRAG: State-Welding
    dragPayload: null,
    setDragPayload: (p) => set({ dragPayload: p }),
    clearDragPayload: () => set({ dragPayload: null }),

    // §SESSION: Save/Resume research sessions
    savedSessions: (() => { try { return JSON.parse(localStorage.getItem('edith_sessions') || '[]') } catch { return [] } })(),
    saveSession: (name) => set((s) => {
        const session: ResearchSession = {
            id: `session-${Date.now()}`,
            name,
            created: new Date().toISOString(),
            activeTab: s.activeTab,
            chatMode: s.chatMode,
            sourcePolicy: s.sourcePolicy,
            answerLength: s.answerLength,
            answerTemplate: s.answerTemplate,
        }
        const sessions = [...s.savedSessions, session]
        localStorage.setItem('edith_sessions', JSON.stringify(sessions))
        return { savedSessions: sessions }
    }),
    restoreSession: (id) => set((s) => {
        const session = s.savedSessions.find(sess => sess.id === id)
        if (!session) return {}
        // Dispatch mission event if filters exist
        if (session.missionFilters) {
            window.dispatchEvent(new CustomEvent('edith:mission', { detail: session.missionFilters }))
        }
        return {
            activeTab: session.activeTab as EdithStore['activeTab'],
            chatMode: session.chatMode as EdithStore['chatMode'],
            sourcePolicy: session.sourcePolicy as EdithStore['sourcePolicy'],
            answerLength: session.answerLength as EdithStore['answerLength'],
            answerTemplate: session.answerTemplate,
        }
    }),
    deleteSavedSession: (id) => set((s) => {
        const sessions = s.savedSessions.filter(sess => sess.id !== id)
        localStorage.setItem('edith_sessions', JSON.stringify(sessions))
        return { savedSessions: sessions }
    }),

    // §ANNOTATIONS: Document annotations
    annotations: (() => { try { return JSON.parse(localStorage.getItem('edith_annotations') || '[]') } catch { return [] } })(),
    addAnnotation: (a) => set((s) => {
        const annotation: Annotation = {
            ...a,
            id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            created: new Date().toISOString(),
        }
        const annotations = [...s.annotations, annotation]
        localStorage.setItem('edith_annotations', JSON.stringify(annotations))
        return { annotations }
    }),
    removeAnnotation: (id) => set((s) => {
        const annotations = s.annotations.filter(a => a.id !== id)
        localStorage.setItem('edith_annotations', JSON.stringify(annotations))
        return { annotations }
    }),
    getAnnotationsForDoc: (sha256): Annotation[] => {
        return (JSON.parse(localStorage.getItem('edith_annotations') || '[]') as Annotation[]).filter((a: Annotation) => a.sha256 === sha256)
    },

    // §TIMELINE: Research activity log
    activityLog: (() => { try { return JSON.parse(localStorage.getItem('edith_activity') || '[]') } catch { return [] } })(),
    logActivity: (type, detail, docSha) => set((s) => {
        const event: ActivityEvent = {
            id: `act-${Date.now()}`,
            type,
            detail,
            docSha,
            timestamp: new Date().toISOString(),
        }
        const log = [...s.activityLog.slice(-200), event]  // Keep last 200 events
        localStorage.setItem('edith_activity', JSON.stringify(log))
        return { activityLog: log }
    }),

    // §COURSE: Course builder state
    activeCourse: (() => { try { const raw = localStorage.getItem('edith_active_course'); return raw ? JSON.parse(raw) : null } catch { return null } })(),
    setActiveCourse: (course) => set(() => {
        if (course) {
            localStorage.setItem('edith_active_course', JSON.stringify(course))
        } else {
            localStorage.removeItem('edith_active_course')
        }
        return { activeCourse: course }
    }),
    clearCourse: () => set(() => {
        localStorage.removeItem('edith_active_course')
        localStorage.removeItem('edith_course_progress')
        return { activeCourse: null, courseProgress: {} }
    }),
    courseProgress: (() => { try { return JSON.parse(localStorage.getItem('edith_course_progress') || '{}') } catch { return {} } })(),
    markReadingComplete: (readingId) => set((s) => {
        const progress = { ...s.courseProgress, [readingId]: true }
        localStorage.setItem('edith_course_progress', JSON.stringify(progress))
        return { courseProgress: progress }
    }),
    courseLoading: false,
    setCourseLoading: (loading) => set({ courseLoading: loading }),

}))
