/**
 * Chat Slice — message history, loading state, persistence
 */
import { StateCreator } from 'zustand'
import type { ChatMessage, Source } from './types'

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
        const trimmed = messages.slice(-200)
        localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(trimmed))
    } catch { /* ignore */ }
}

export interface ChatSlice {
    messages: ChatMessage[]
    isLoading: boolean
    addMessage: (msg: ChatMessage) => void
    updateMessage: (id: string, fields: Partial<ChatMessage>) => void
    setLoading: (loading: boolean) => void
    clearMessages: () => void

    // Pinned sources (Inspector multi-select)
    pinnedSources: Source[]
    addPinnedSource: (s: Source) => void
    removePinnedSource: (sha: string) => void
    clearPinned: () => void

    // Pinned answers (knowledge cards)
    pinnedAnswers: ChatMessage[]
    pinAnswer: (msg: ChatMessage) => void
    unpinAnswer: (id: string) => void

    // Streaming stage (Logic-Trace)
    streamingStage: 'idle' | 'routing' | 'retrieving' | 'grounding' | 'synthesizing' | 'correcting'
    setStreamingStage: (stage: ChatSlice['streamingStage']) => void
    stageLog: string[]
    addStageLog: (entry: string) => void
    clearStageLog: () => void

    // Verify / Double-Check mode
    verifyMode: boolean
    setVerifyMode: (v: boolean) => void
}

export const createChatSlice: StateCreator<ChatSlice> = (set) => ({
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

    pinnedSources: [],
    addPinnedSource: (s) => set((st) => {
        if (st.pinnedSources.some(p => p.sha256 === s.sha256 && p.chunk === s.chunk)) return st
        return { pinnedSources: [...st.pinnedSources, s] }
    }),
    removePinnedSource: (sha) => set((st) => ({
        pinnedSources: st.pinnedSources.filter(p => p.sha256 !== sha)
    })),
    clearPinned: () => set({ pinnedSources: [] }),

    pinnedAnswers: [],
    pinAnswer: (msg) => set((s) => {
        if (s.pinnedAnswers.some(p => p.id === msg.id)) return s
        return { pinnedAnswers: [...s.pinnedAnswers, { ...msg, pinned: true }] }
    }),
    unpinAnswer: (id) => set((s) => ({
        pinnedAnswers: s.pinnedAnswers.filter(p => p.id !== id)
    })),

    streamingStage: 'idle',
    setStreamingStage: (stage) => set({ streamingStage: stage }),
    stageLog: [],
    addStageLog: (entry) => set((s) => ({ stageLog: [...s.stageLog.slice(-20), entry] })),
    clearStageLog: () => set({ stageLog: [] }),

    verifyMode: false,
    setVerifyMode: (v) => set({ verifyMode: v }),
})
