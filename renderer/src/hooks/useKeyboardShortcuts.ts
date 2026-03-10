import { useEffect } from 'react'
import { useEdithStore } from '../store'

/**
 * Global keyboard shortcuts for the Edith app.
 * Call this hook once in the root component.
 */
export function useKeyboardShortcuts(callbacks: {
    togglePalette: () => void
    newChat?: () => void
    openSettings?: () => void
}) {
    const setActiveTab = useEdithStore(s => s.setActiveTab)
    const setActiveMode = useEdithStore(s => s.setActiveMode)
    const clearMessages = useEdithStore(s => s.clearMessages)

    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            const mod = e.metaKey || e.ctrlKey

            // Cmd+K -- Command palette
            if (mod && e.key === 'k') {
                e.preventDefault()
                callbacks.togglePalette()
                return
            }

            // Cmd+N -- New chat
            if (mod && e.key === 'n') {
                e.preventDefault()
                clearMessages()
                callbacks.newChat?.()
                return
            }

            // Cmd+, -- Open settings
            if (mod && e.key === ',') {
                e.preventDefault()
                callbacks.openSettings?.()
                return
            }

            // Cmd+1..9 -- Switch tabs
            const tabKeys: Record<string, string> = {
                '1': 'chat',
                '2': 'library',
                '3': 'analysis',
                '4': 'system',
                '5': 'settings',
            }
            if (mod && tabKeys[e.key]) {
                e.preventDefault()
                setActiveTab(tabKeys[e.key])
                return
            }

            // Cmd+Shift+R -- Re-index
            if (mod && e.shiftKey && e.key === 'R') {
                e.preventDefault()
                fetch('/api/index/run', { method: 'POST' })
                    .then(() => useEdithStore.getState().addToast('success', 'Re-indexing started'))
                    .catch(() => useEdithStore.getState().addToast('error', 'Re-index failed'))
                return
            }

            // §WELD: Cmd+E -- Save State Weld (snapshot session to Bolt)
            if (mod && !e.shiftKey && e.key === 'e') {
                e.preventDefault()
                fetch('/api/state/save-weld', { method: 'POST' })
                    .then(r => r.json())
                    .then(d => {
                        if (d.status === 'saved') {
                            useEdithStore.getState().addToast('success', 'State welded to Bolt')
                        } else {
                            useEdithStore.getState().addToast('warning', d.error || 'Weld failed')
                        }
                    })
                    .catch(() => useEdithStore.getState().addToast('error', 'State weld failed'))
                return
            }

            // Cmd+Shift+E -- Export current chat to Word
            if (mod && e.shiftKey && e.key === 'E') {
                e.preventDefault()
                const msgs = useEdithStore.getState().messages
                if (msgs.length > 0) {
                    fetch('/api/export/word', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: msgs }) })
                        .then(() => useEdithStore.getState().addToast('success', 'Exported to Word'))
                        .catch(() => useEdithStore.getState().addToast('error', 'Export failed'))
                }
                return
            }

            // Cmd+Shift+1/2/3 -- Switch intent modes
            if (mod && e.shiftKey && e.key === '1') { e.preventDefault(); setActiveMode('research'); return }
            if (mod && e.shiftKey && e.key === '2') { e.preventDefault(); setActiveMode('analysis'); return }
            if (mod && e.shiftKey && e.key === '3') { e.preventDefault(); setActiveMode('synthesis'); return }
            if (mod && e.shiftKey && e.key === '0') { e.preventDefault(); setActiveMode('classic'); return }

            // Cmd+Shift+D -- Toggle Doctor panel
            if (mod && e.shiftKey && e.key === 'D') {
                e.preventDefault()
                setActiveTab('system')  // 'doctor' -> 'system' via store alias
                return
            }
        }

        window.addEventListener('keydown', handler)
        return () => window.removeEventListener('keydown', handler)
    }, [callbacks, setActiveTab, clearMessages])
}
