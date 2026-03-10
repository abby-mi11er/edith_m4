import { startTransition, useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { useEdithStore } from '../store'

interface SearchResult {
    id: string
    title: string
    snippet: string
    source: string
    score: number
}

interface Action {
    id: string
    label: string
    icon: string
    category: string
    shortcut?: string
    action: () => void
}

interface CommandPaletteProps {
    open: boolean
    onClose: () => void
    onSelectDocument?: (result: SearchResult) => void
    registeredCommands?: Action[]
}

// §12.10 & §12.9: History and pinned commands persistence
function loadCmdHistory(): string[] {
    try { return JSON.parse(localStorage.getItem('edith_cmd_history') || '[]') } catch { return [] }
}
function saveCmdHistory(h: string[]) {
    try { localStorage.setItem('edith_cmd_history', JSON.stringify(h.slice(-20))) } catch { /* offline fallback */ }
}
function loadPinnedCommands(): string[] {
    try { return JSON.parse(localStorage.getItem('edith_pinned_cmds') || '[]') } catch { return [] }
}
function savePinnedCommands(ids: string[]) {
    try { localStorage.setItem('edith_pinned_cmds', JSON.stringify(ids)) } catch { /* offline fallback */ }
}

// §12.2: Recent files
function loadRecentFiles(): SearchResult[] {
    try { return JSON.parse(localStorage.getItem('edith_recent_files') || '[]') } catch { return [] }
}
function saveRecentFiles(files: SearchResult[]) {
    try { localStorage.setItem('edith_recent_files', JSON.stringify(files.slice(-10))) } catch { /* offline fallback */ }
}

export default function CommandPalette({ open, onClose, onSelectDocument, registeredCommands = [] }: CommandPaletteProps) {
    const [query, setQuery] = useState('')
    const [results, setResults] = useState<SearchResult[]>([])
    const [activeIndex, setActiveIndex] = useState(0)
    const [loading, setLoading] = useState(false)
    const inputRef = useRef<HTMLInputElement>(null)
    const debounceRef = useRef<number | null>(null)

    // §4.0: Wire store actions for answer controls
    const { setAnswerLength, setAnswerTemplate, setActiveTab } = useEdithStore()
    const navigateToTab = useCallback((tabId: string) => {
        startTransition(() => setActiveTab(tabId))
        onClose()
    }, [onClose, setActiveTab])

    // §12.10: Command history
    const [cmdHistory, setCmdHistory] = useState(loadCmdHistory)
    const [historyIndex, setHistoryIndex] = useState(-1)

    // §12.9: Pinned commands
    const [pinnedIds, setPinnedIds] = useState(loadPinnedCommands)

    // §12.2: Recent files
    const [recentFiles, setRecentFiles] = useState(loadRecentFiles)

    // §12.7: Preview pane
    const [previewItem, setPreviewItem] = useState<SearchResult | null>(null)

    // §12.1: Scoped search mode
    const scopePrefix = useMemo(() => {
        if (query.startsWith('>')) return 'actions'
        if (query.startsWith('@')) return 'authors'
        if (query.startsWith('#')) return 'tags'
        if (query.startsWith('/')) return 'settings'
        return null
    }, [query])

    // §12.6: Built-in actions with keyboard shortcuts
    const actions: Action[] = [
        { id: 'new-chat', label: 'New Chat', icon: '', category: 'Actions', shortcut: '⌘N', action: () => { onClose() } },
        { id: 'settings', label: 'Open Settings', icon: '', category: 'Actions', shortcut: '⌘,', action: () => { window.edithDesktop?.openSetup(); onClose() } },
        { id: 'index', label: 'Run Indexing', icon: '', category: 'Actions', shortcut: '⌘I', action: () => { fetch('/api/index/run', { method: 'POST' }); onClose() } },
        { id: 'workbench', label: 'Switch to Workbench', icon: '', category: 'Actions', shortcut: '⌘W', action: () => onClose() },
        { id: 'export-notes', label: 'Export Notes', icon: '', category: 'Actions', action: () => onClose() },
        { id: 'doctor', label: 'System Health Check', icon: '', category: 'Actions', action: () => navigateToTab('doctor') },
        { id: 'lit-review', label: 'New Literature Review', icon: '', category: 'Research', action: () => onClose() },
        { id: 'research-design', label: 'New Research Design', icon: '', category: 'Research', action: () => onClose() },
        // §4.0: Answer length controls
        { id: 'len-brief', label: 'Answer Length: Brief', icon: '', category: 'Answer', action: () => { setAnswerLength('brief'); onClose() } },
        { id: 'len-standard', label: 'Answer Length: Standard', icon: '', category: 'Answer', action: () => { setAnswerLength('standard'); onClose() } },
        { id: 'len-exhaustive', label: 'Answer Length: Exhaustive', icon: '', category: 'Answer', action: () => { setAnswerLength('exhaustive'); onClose() } },
        // §4.0: Answer template selection
        { id: 'tpl-memo', label: 'Template: Policy Memo', icon: '', category: 'Template', action: () => { setAnswerTemplate('memo'); onClose() } },
        { id: 'tpl-exec', label: 'Template: Executive Summary', icon: '', category: 'Template', action: () => { setAnswerTemplate('executive_summary'); onClose() } },
        { id: 'tpl-blog', label: 'Template: Blog Post', icon: '', category: 'Template', action: () => { setAnswerTemplate('blog'); onClose() } },
        { id: 'tpl-prereg', label: 'Template: Pre-Registration', icon: '', category: 'Template', action: () => { setAnswerTemplate('pre_registration'); onClose() } },
        { id: 'tpl-litrev', label: 'Template: Literature Review', icon: '', category: 'Template', action: () => { setAnswerTemplate('lit_review'); onClose() } },
        { id: 'tpl-design', label: 'Template: Research Design', icon: '', category: 'Template', action: () => { setAnswerTemplate('research_design'); onClose() } },
        { id: 'tpl-default', label: 'Template: Default Academic', icon: '', category: 'Template', action: () => { setAnswerTemplate('default'); onClose() } },
        // §4.0: Export actions
        { id: 'export-refworks', label: 'Export Sources: RefWorks', icon: '', category: 'Export', action: () => onClose() },
        { id: 'export-ris', label: 'Export Sources: RIS', icon: '', category: 'Export', action: () => onClose() },
        // ── Panel Navigation ──
        { id: 'nav-chat', label: 'Open Chat', icon: '', category: 'Navigation', action: () => navigateToTab('chat') },
        { id: 'nav-context', label: 'Open Documents', icon: '', category: 'Navigation', action: () => navigateToTab('documents') },
        { id: 'nav-tools', label: 'Open Method Lab', icon: '', category: 'Navigation', action: () => navigateToTab('tools') },
        { id: 'nav-system', label: 'Open Doctor', icon: '', category: 'Navigation', action: () => navigateToTab('doctor') },
        { id: 'nav-settings', label: 'Open Settings', icon: '', category: 'Navigation', action: () => navigateToTab('settings') },
        // ── System API commands ──
        { id: 'sys-boot', label: 'System: Boot Citadel', icon: '', category: 'System', action: () => { fetch('/api/boot'); onClose() } },
        { id: 'sys-vault', label: 'System: Init Vault', icon: '', category: 'System', action: () => { fetch('/api/vault/init', { method: 'POST' }); onClose() } },
        { id: 'sys-maint', label: 'System: Run Maintenance', icon: '', category: 'System', action: () => { fetch('/api/maintenance/run', { method: 'POST' }); onClose() } },
        { id: 'sys-heal', label: 'System: Auto-Heal', icon: '', category: 'System', action: () => { fetch('/api/fix/all', { method: 'POST' }); onClose() } },
        // ── Backend Tool Commands (with active fetch + toast) ──
        {
            id: 'tool-sniper', label: 'Run Sniper Audit', icon: '', category: 'Tools', action: () => {
                fetch('/api/sniper/audit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"paper_text":"audit last"}' })
                window.dispatchEvent(new CustomEvent('edith-toast', { detail: { type: 'info', message: 'Sniper audit started' } }))
                onClose()
            }
        },
        {
            id: 'tool-batch', label: 'Run Batch Questions', icon: 'B', category: 'Tools', action: () => {
                window.dispatchEvent(new CustomEvent('edith-toast', { detail: { type: 'info', message: 'Paste multiple questions in chat for batch processing' } }))
                navigateToTab('chat')
            }
        },
        // ── Export with Active Downloads ──
        {
            id: 'export-latex-active', label: 'Export: Download LaTeX', icon: '', category: 'Export', action: () => {
                fetch('/api/export/latex', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"content":"last"}' })
                    .then(r => r.blob()).then(b => { const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = 'export.tex'; a.click() })
                window.dispatchEvent(new CustomEvent('edith-toast', { detail: { type: 'success', message: 'LaTeX downloaded' } }))
                onClose()
            }
        },
        {
            id: 'export-word-active', label: 'Export: Download Word', icon: '', category: 'Export', action: () => {
                fetch('/api/export/word', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"content":"last"}' })
                    .then(r => r.blob()).then(b => { const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = 'export.docx'; a.click() })
                window.dispatchEvent(new CustomEvent('edith-toast', { detail: { type: 'success', message: 'Word downloaded' } }))
                onClose()
            }
        },
        {
            id: 'export-notion-active', label: 'Export: Push to Notion', icon: 'N', category: 'Export', action: () => {
                window.dispatchEvent(new CustomEvent('export-notion', { detail: { thread: 'active' } }))
                window.dispatchEvent(new CustomEvent('edith-toast', { detail: { type: 'info', message: 'Pushed to Notion' } }))
                onClose()
            }
        },
        // ── Training Controls ──
        {
            id: 'train-status', label: 'Training: Show DPO Pair Count', icon: '', category: 'Training', action: () => {
                fetch('/api/training/status').then(r => r.json()).then(d =>
                    window.dispatchEvent(new CustomEvent('edith-toast', { detail: { type: 'info', message: `${d.pair_count || 0} DPO pairs collected` } }))
                ); onClose()
            }
        },
        {
            id: 'train-trigger', label: 'Training: Trigger Fine-Tune', icon: 'T', category: 'Training', action: () => {
                fetch('/api/training/trigger', { method: 'POST' }).then(r => r.json()).then(d => {
                    window.dispatchEvent(new CustomEvent('edith-toast', { detail: { type: 'success', message: 'Fine-tune triggered' } }))
                }); onClose()
            }
        },
        {
            id: 'train-costs', label: 'Training: Show Costs', icon: '', category: 'Training', action: () => {
                fetch('/api/training/costs').then(r => r.json()).then(d =>
                    window.dispatchEvent(new CustomEvent('edith-toast', { detail: { type: 'info', message: `Training: $${d.total_cost?.toFixed(2) || '0.00'}` } }))
                ); onClose()
            }
        },
        // ── Resilience & Cache ──
        {
            id: 'resilience-status', label: 'Resilience: Show Status', icon: 'R', category: 'System', action: () => {
                fetch('/api/resilience/status').then(r => r.json()).then(d => {
                    window.dispatchEvent(new CustomEvent('edith-toast', { detail: { type: 'info', message: `Cache: ${((d.cache?.hit_rate || 0) * 100).toFixed(0)}% · Requests: ${d.active_requests || 0}` } }))
                }); onClose()
            }
        },
        {
            id: 'resilience-cache-clear', label: 'Resilience: Clear Cache', icon: '', category: 'System', action: () => {
                fetch('/api/resilience/cache/invalidate', { method: 'POST' })
                window.dispatchEvent(new CustomEvent('edith-toast', { detail: { type: 'success', message: 'Response cache cleared' } }))
                onClose()
            }
        },
        {
            id: 'resilience-costs', label: 'Session: Show Costs', icon: '', category: 'System', action: () => {
                fetch('/api/session-costs').then(r => r.json()).then(d =>
                    window.dispatchEvent(new CustomEvent('edith-toast', { detail: { type: 'info', message: `Session: $${d.total_cost_usd?.toFixed(4) || '0.00'} (${d.request_count || 0} requests)` } }))
                ); onClose()
            }
        },
        ...registeredCommands,
    ]

    useEffect(() => {
        if (open && inputRef.current) {
            inputRef.current.focus()
            setQuery('')
            setResults([])
            setActiveIndex(0)
            setHistoryIndex(-1)
            setPreviewItem(null)
        }
    }, [open])

    const searchDocs = useCallback(async (q: string) => {
        // §12.1: Strip scope prefix
        const cleanQ = q.replace(/^[>#@/]\s*/, '').trim()
        if (!cleanQ) {
            setResults([])
            return
        }
        setLoading(true)
        try {
            const res = await fetch(`/api/search?q=${encodeURIComponent(cleanQ)}&limit=10`)
            if (res.ok) {
                const data = await res.json()
                setResults(data.results || [])
            }
        } catch { /* offline fallback */ }
        setLoading(false)
    }, [])

    const handleInput = (value: string) => {
        setQuery(value)
        setActiveIndex(0)
        setHistoryIndex(-1)
        if (debounceRef.current) clearTimeout(debounceRef.current)
        // §12.1: Only search docs if not in action/settings scope
        if (!value.startsWith('>') && !value.startsWith('/')) {
            debounceRef.current = window.setTimeout(() => searchDocs(value), 250)
        }
    }

    // §12.3: Fuzzy match with highlighting
    const highlightMatch = (text: string, q: string): React.ReactNode => {
        if (!q) return text
        const clean = q.replace(/^[>#@/]\s*/, '').toLowerCase()
        if (!clean) return text
        const parts: React.ReactNode[] = []
        let lastIdx = 0
        const lower = text.toLowerCase()
        for (let i = 0; i < clean.length; i++) {
            const idx = lower.indexOf(clean[i], lastIdx)
            if (idx === -1) break
            if (idx > lastIdx) parts.push(text.slice(lastIdx, idx))
            parts.push(<span key={i} className="cmd-highlight">{text[idx]}</span>)
            lastIdx = idx + 1
        }
        if (lastIdx < text.length) parts.push(text.slice(lastIdx))
        return <>{parts}</>
    }

    // §12.1: Filter based on scope
    const filteredActions = useMemo(() => {
        const cleanQ = query.replace(/^[>#@/]\s*/, '').toLowerCase()
        let filtered = actions
        if (scopePrefix === 'actions' || scopePrefix === 'settings') {
            filtered = actions.filter(a => a.label.toLowerCase().includes(cleanQ))
        } else if (!scopePrefix && query) {
            filtered = actions.filter(a => a.label.toLowerCase().includes(query.toLowerCase()))
        }
        // §12.9: Pin items to top
        return [...filtered.filter(a => pinnedIds.includes(a.id)), ...filtered.filter(a => !pinnedIds.includes(a.id))]
    }, [query, actions, scopePrefix, pinnedIds])

    const allItems = useMemo(() => [
        ...filteredActions.map(a => ({ type: 'action' as const, data: a })),
        ...results.map(r => ({ type: 'result' as const, data: r })),
    ], [filteredActions, results])

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') {
            onClose()
        } else if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActiveIndex(i => Math.min(i + 1, allItems.length - 1))
        } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            // §12.10: Navigate history when at top
            if (activeIndex === 0 && !query) {
                setHistoryIndex(prev => {
                    const next = Math.min(prev + 1, cmdHistory.length - 1)
                    if (next >= 0 && cmdHistory[cmdHistory.length - 1 - next]) {
                        setQuery(cmdHistory[cmdHistory.length - 1 - next])
                    }
                    return next
                })
            } else {
                setActiveIndex(i => Math.max(i - 1, 0))
            }
        } else if (e.key === 'Tab') {
            // §12.4: Tab to autocomplete
            e.preventDefault()
            if (allItems[activeIndex]) {
                const item = allItems[activeIndex]
                if (item.type === 'action') {
                    setQuery((item.data as Action).label)
                } else if (item.type === 'result') {
                    setQuery((item.data as SearchResult).title)
                }
            }
        } else if (e.key === 'Enter' && allItems[activeIndex]) {
            const item = allItems[activeIndex]
            // §12.10: Save to history
            if (query.trim()) {
                const updated = [...cmdHistory, query.trim()]
                setCmdHistory(updated)
                saveCmdHistory(updated)
            }
            if (item.type === 'action') {
                (item.data as Action).action()
            } else if (item.type === 'result' && onSelectDocument) {
                const result = item.data as SearchResult
                onSelectDocument(result)
                // §12.2: Save to recent files
                const updated = [result, ...recentFiles.filter(f => f.id !== result.id)].slice(0, 10)
                setRecentFiles(updated)
                saveRecentFiles(updated)
                onClose()
            }
        }
    }

    // §12.9: Toggle pin
    const togglePin = (id: string, e: React.MouseEvent) => {
        e.stopPropagation()
        const updated = pinnedIds.includes(id) ? pinnedIds.filter(p => p !== id) : [...pinnedIds, id]
        setPinnedIds(updated)
        savePinnedCommands(updated)
    }

    if (!open) return null

    return (
        <div className="cmd-palette-overlay" onClick={onClose}>
            <div className="cmd-palette" onClick={e => e.stopPropagation()}>
                <div className="cmd-palette-input-row">
                    {/* §12.1: Scope indicator */}
                    {scopePrefix && (
                        <span className="cmd-palette-scope">{scopePrefix}</span>
                    )}
                    <span className="cmd-palette-icon">/</span>
                    <input ref={inputRef} type="text" value={query} onChange={e => handleInput(e.target.value)}
                        onKeyDown={handleKeyDown} placeholder="Search documents, type > for actions, @ for authors, # for tags"
                        className="cmd-palette-input" />
                    <kbd className="cmd-palette-kbd">ESC</kbd>
                </div>

                {/* §12.1: Scope hints */}
                {!query && (
                    <div className="cmd-palette-hints">
                        <span className="cmd-hint" onClick={() => handleInput('> ')}>{'>'} Actions</span>
                        <span className="cmd-hint" onClick={() => handleInput('@ ')}>@ Authors</span>
                        <span className="cmd-hint" onClick={() => handleInput('# ')}># Tags</span>
                        <span className="cmd-hint" onClick={() => handleInput('/ ')}>/ Settings</span>
                    </div>
                )}

                <div className="cmd-palette-body">
                    <div className={`cmd-palette-results ${previewItem ? 'cmd-palette-results--with-preview' : ''}`}>
                        {loading && <div className="cmd-palette-loading">Searching...</div>}

                        {/* §12.2: Recent files (shown when no query) */}
                        {!query && recentFiles.length > 0 && (
                            <div className="cmd-palette-section">
                                <div className="cmd-palette-section-label">Recent Files</div>
                                {recentFiles.slice(0, 5).map((r, i) => (
                                    <div key={`recent-${r.id}`} className="cmd-palette-item"
                                        onClick={() => { onSelectDocument?.(r); onClose() }}
                                        onMouseEnter={() => setPreviewItem(r)}>
                                        <span className="cmd-item-icon"></span>
                                        <span className="cmd-item-label">{r.title}</span>
                                        <span className="cmd-item-source">{r.source}</span>
                                    </div>
                                ))}
                            </div>
                        )}

                        {filteredActions.length > 0 && (
                            <div className="cmd-palette-section">
                                <div className="cmd-palette-section-label">
                                    {scopePrefix === 'actions' ? 'Commands' : 'Actions'}
                                </div>
                                {filteredActions.map((a, i) => (
                                    <div key={a.id}
                                        className={`cmd-palette-item ${activeIndex === i ? 'active' : ''} ${pinnedIds.includes(a.id) ? 'pinned' : ''}`}
                                        onClick={() => a.action()}
                                        onMouseEnter={() => setActiveIndex(i)}>
                                        <span className="cmd-item-icon">{a.icon}</span>
                                        <span className="cmd-item-label">{highlightMatch(a.label, query)}</span>
                                        {/* §12.6: Keyboard shortcut hint */}
                                        {a.shortcut && <kbd className="cmd-item-shortcut">{a.shortcut}</kbd>}
                                        {/* §12.9: Pin button */}
                                        <button className="cmd-item-pin" onClick={e => togglePin(a.id, e)}>
                                            {pinnedIds.includes(a.id) ? '⭐' : ''}
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {results.length > 0 && (
                            <div className="cmd-palette-section">
                                <div className="cmd-palette-section-label">Documents</div>
                                {results.map((r, i) => {
                                    const idx = filteredActions.length + i
                                    return (
                                        <div key={r.id || i}
                                            className={`cmd-palette-item ${activeIndex === idx ? 'active' : ''}`}
                                            onClick={() => { onSelectDocument?.(r); onClose() }}
                                            onMouseEnter={() => { setActiveIndex(idx); setPreviewItem(r) }}>
                                            <span className="cmd-item-icon"></span>
                                            <div className="cmd-item-content">
                                                {/* §12.3: Highlight matched chars */}
                                                <span className="cmd-item-label">{highlightMatch(r.title, query)}</span>
                                                <span className="cmd-item-snippet">{r.snippet}</span>
                                            </div>
                                            <span className="cmd-item-score">{Math.round(r.score * 100)}%</span>
                                        </div>
                                    )
                                })}
                            </div>
                        )}

                        {query && !loading && allItems.length === 0 && (
                            <div className="cmd-palette-empty">
                                No results for "{query}"
                                {/* §12.8: Natural language action hint */}
                                <button className="cmd-palette-nlp-btn" onClick={() => {
                                    // Dispatch natural language to chat
                                    onClose()
                                }}>
                                    Ask Winnie: "{query}"
                                </button>
                            </div>
                        )}
                    </div>

                    {/* §12.7: Preview pane */}
                    {previewItem && (
                        <div className="cmd-palette-preview">
                            <h4>{previewItem.title}</h4>
                            <p className="cmd-preview-source">{previewItem.source}</p>
                            <p className="cmd-preview-snippet">{previewItem.snippet}</p>
                            <span className="cmd-preview-score">Relevance: {Math.round(previewItem.score * 100)}%</span>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
