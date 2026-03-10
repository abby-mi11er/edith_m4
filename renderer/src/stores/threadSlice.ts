/**
 * Thread Slice — research thread management with persistence
 */
import { StateCreator } from 'zustand'
import type { ChatMessage } from './types'

export interface ResearchThread {
    id: string
    name: string
    subfield: string
    messages: ChatMessage[]
    createdAt: number
    updatedAt: number
}

export interface ThreadSlice {
    threads: ResearchThread[]
    activeThreadId: string | null
    createThread: (name: string, subfield?: string) => void
    switchThread: (id: string) => void
    renameThread: (id: string, name: string) => void
    deleteThread: (id: string) => void
    updateThreadSubfield: (id: string, subfield: string) => void
}

function persistMessages(messages: ChatMessage[]) {
    try {
        localStorage.setItem('edith_chat_history', JSON.stringify(messages.slice(-200)))
    } catch { /* ignore */ }
}

export const createThreadSlice: StateCreator<ThreadSlice & { messages: ChatMessage[] }, [], [], ThreadSlice> = (set) => ({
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
})
