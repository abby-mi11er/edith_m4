/**
 * Edith Store — composed from domain-specific slices
 *
 * Slices:
 *   chatSlice    — messages, pinned sources/answers, streaming stage
 *   threadSlice  — research thread management
 *   uiSlice      — tabs, toasts, selection, backend/drive status
 *   settingsSlice — model, policy, theme, answer controls
 *
 * Types:
 *   types.ts     — shared interfaces (ChatMessage, Source, Selection, etc.)
 *
 * Usage:
 *   import { useEdithStore } from '../stores'
 *   const { messages, addMessage } = useEdithStore()
 */
export type { ChatMessage, Source, Selection, GraphFilter, DocFocus, DriveStatus, ToastMessage } from './types'
export type { ChatSlice } from './chatSlice'
export type { ThreadSlice, ResearchThread } from './threadSlice'
export type { UISlice } from './uiSlice'
export type { SettingsSlice } from './settingsSlice'

// Re-export the master store from store.ts for full backward compatibility
// All existing imports of `useEdithStore` from '../store' continue to work.
// New code can import from '../stores' to get individual slice types.
export { useEdithStore } from '../store'
