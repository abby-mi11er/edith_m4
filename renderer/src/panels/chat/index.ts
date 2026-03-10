/**
 * ChatPanel Sub-Components Architecture
 *
 * Splits the 1,573-line ChatPanel into focused components:
 *
 * ChatPanel.tsx (main orchestrator)
 *   ├── ChatInput.tsx       — Input area, voice button, send button
 *   ├── ChatMessage.tsx     — Individual message rendering + actions
 *   ├── ChatExportMenu.tsx  — Export dropdown (Word, LaTeX, RIS, etc.)
 *   └── ChatLogicTrace.tsx  — Streaming stage visualization
 *
 * Migration: Extract each component when ready. Import from chat/ folder.
 *   import { ChatInput } from './chat/ChatInput'
 */

export { ChatPanel } from '../ChatPanel'

// Sub-component stubs — extract from ChatPanel when ready
// Each will receive props from ChatPanel's state

export interface ChatInputProps {
    input: string
    setInput: (v: string) => void
    onSend: () => void
    isStreaming: boolean
    isRecording: boolean
    onToggleVoice: () => void
}

export interface ChatMessageProps {
    msg: {
        id: string
        role: 'user' | 'assistant'
        content: string
        citations?: string[]
        sources?: unknown[]
    }
    onFeedback: (rating: 'up' | 'down') => void
    onExport: (format: string) => void
    onFork: (msgId: string) => void
}

export interface ChatExportMenuProps {
    messageContent: string
    onExport: (format: string) => void
    onClose: () => void
}

export interface ChatLogicTraceProps {
    stage: string
    stageLog: string[]
    isStreaming: boolean
}
