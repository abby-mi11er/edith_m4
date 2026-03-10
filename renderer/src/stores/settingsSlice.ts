/**
 * Settings Slice — model, policy, theme, answer controls
 */
import { StateCreator } from 'zustand'

type Theme = 'dark' | 'light'

function loadTheme(): Theme {
    try {
        const saved = localStorage.getItem('edith_theme')
        if (saved === 'light' || saved === 'dark') return saved
    } catch { /* ignore */ }
    return 'light'
}

export interface SettingsSlice {
    sourcePolicy: 'files_only' | 'web_only' | 'files_web'
    setSourcePolicy: (p: SettingsSlice['sourcePolicy']) => void
    chatMode: 'grounded' | 'general'
    setChatMode: (m: SettingsSlice['chatMode']) => void

    theme: Theme
    toggleTheme: () => void

    answerLength: 'brief' | 'standard' | 'exhaustive'
    setAnswerLength: (l: SettingsSlice['answerLength']) => void
    answerTemplate: string
    setAnswerTemplate: (t: string) => void

    selectedModel: string
    setSelectedModel: (m: string) => void
}

export const createSettingsSlice: StateCreator<SettingsSlice> = (set) => ({
    sourcePolicy: 'files_only',
    setSourcePolicy: (p) => set({ sourcePolicy: p }),
    chatMode: 'grounded',
    setChatMode: (m) => set({ chatMode: m }),

    theme: loadTheme(),
    toggleTheme: () => set((s) => {
        const next = s.theme === 'dark' ? 'light' : 'dark'
        localStorage.setItem('edith_theme', next)
        document.documentElement.setAttribute('data-theme', next)
        return { theme: next }
    }),

    answerLength: 'standard',
    setAnswerLength: (l) => set({ answerLength: l }),
    answerTemplate: 'default',
    setAnswerTemplate: (t) => set({ answerTemplate: t }),

    selectedModel: 'gemini-2.5-flash',
    setSelectedModel: (m) => set({ selectedModel: m }),
})
