import { useState, useEffect, useCallback } from 'react'
import { useEdithStore } from '../store'

/* ── SuggestionsBar ───────────────────────────────────────────
   Contextual action bar that watches what the user is doing
   and surfaces M4's deep tools when relevant.
   ──────────────────────────────────────────────────────────── */

export interface Suggestion {
    id: string
    icon: string
    label: string
    action: string  // panel ID to navigate to, or 'custom'
    context?: Record<string, unknown>  // data to pass to the target panel
    priority: number  // higher = shown first
}

// Global event bus for suggestions — panels emit, bar displays
type SuggestionListener = (suggestions: Suggestion[]) => void
const listeners: Set<SuggestionListener> = new Set()
let currentSuggestions: Suggestion[] = []

export function emitSuggestions(suggestions: Suggestion[]) {
    currentSuggestions = suggestions
    listeners.forEach(fn => fn(suggestions))
}

export function appendSuggestion(suggestion: Suggestion) {
    // Replace if same ID exists, otherwise append (max 5)
    const existing = currentSuggestions.filter(s => s.id !== suggestion.id)
    currentSuggestions = [...existing, suggestion].slice(-5)
    listeners.forEach(fn => fn(currentSuggestions))
}

export function clearSuggestions() {
    currentSuggestions = []
    listeners.forEach(fn => fn([]))
}

// Default contextual suggestions based on active panel
function getDefaultSuggestions(activeTab: string): Suggestion[] {
    switch (activeTab) {
        case 'chat':
            return [
                { id: 'chat-library', icon: 'L', label: 'Browse your papers in Library', action: 'documents', priority: 1 },
                { id: 'chat-discover', icon: 'D', label: 'Find new papers on OpenAlex', action: 'search', priority: 2 },
            ]
        case 'documents':
            return [
                { id: 'lib-upload', icon: '+', label: 'Drag PDFs here to index them', action: 'custom', priority: 1 },
                { id: 'lib-ask', icon: 'W', label: 'Ask Winnie about your papers', action: 'chat', priority: 2 },
            ]
        case 'forensic':
            return [
                { id: 'forensic-causal', icon: 'CL', label: 'Test causal claims in Causal Lab', action: 'causal', priority: 1 },
                { id: 'forensic-socratic', icon: 'So', label: 'Debate this paper in Socratic Chamber', action: 'socratic', priority: 2 },
            ]
        case 'tools':
            return [
                { id: 'vibe-datasets', icon: 'Ds', label: 'View available datasets', action: 'datasets', priority: 1 },
            ]
        case 'atlas':
            return [
                { id: 'dive-forensic', icon: 'ML', label: 'Run full forensic audit', action: 'forensic', priority: 1 },
                { id: 'dive-citations', icon: 'Ci', label: 'Explore citation network', action: 'map', priority: 2 },
            ]
        default:
            return []
    }
}

export default function SuggestionsBar() {
    const { activeTab, setActiveTab } = useEdithStore()
    const [suggestions, setSuggestions] = useState<Suggestion[]>([])
    const [dismissed, setDismissed] = useState(false)

    // Listen for panel-emitted suggestions
    useEffect(() => {
        const handler: SuggestionListener = (newSuggestions) => {
            setSuggestions(newSuggestions.sort((a, b) => b.priority - a.priority).slice(0, 4))
            setDismissed(false)
        }
        listeners.add(handler)
        return () => { listeners.delete(handler) }
    }, [])

    // Show default suggestions when tab changes
    useEffect(() => {
        const defaults = getDefaultSuggestions(activeTab)
        setSuggestions(defaults)
        setDismissed(false)
    }, [activeTab])

    const handleClick = useCallback((suggestion: Suggestion) => {
        if (suggestion.action !== 'custom') {
            setActiveTab(suggestion.action)
        }
    }, [setActiveTab])

    if (dismissed || suggestions.length === 0) return null

    return (
        <div className="suggestions-bar" role="complementary" aria-label="Contextual suggestions">
            <div className="suggestions-bar__inner">
                {suggestions.map(s => (
                    <button
                        key={s.id}
                        className="suggestions-bar__item"
                        onClick={() => handleClick(s)}
                        title={s.label}
                    >
                        <span className="suggestions-bar__icon">{s.icon}</span>
                        <span className="suggestions-bar__label">{s.label}</span>
                    </button>
                ))}
                <button
                    className="suggestions-bar__dismiss"
                    onClick={() => setDismissed(true)}
                    aria-label="Dismiss suggestions"
                >
                    ✕
                </button>
            </div>
        </div>
    )
}
