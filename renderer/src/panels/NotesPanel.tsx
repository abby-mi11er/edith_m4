import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { useEdithStore } from '../store'
import { usePanelTracker, useExport } from '../hooks/usePanelImprovements'
import { useSwipeDismiss, useDoubleTap } from '../hooks/useTouchGestures'

interface Note {
    id: string
    title: string
    content: string
    status: 'draft' | 'committed'
    linked_doc?: string | null
    linked_chat?: string | null
    tags: string[]
    created: string
    updated: string
    // §6.2: Template type
    template?: string | null
}

// §6.1: Note templates
const NOTE_TEMPLATES: { id: string; name: string; icon: string; content: string }[] = [
    { id: 'blank', name: 'Blank', icon: 'B', content: '' },
    { id: 'lit-review', name: 'Lit Review', icon: 'L', content: '# Literature Review\n\n## Summary\n\n## Key Findings\n\n## Methodology\n\n## Gaps Identified\n\n## References\n' },
    { id: 'meeting', name: 'Meeting Notes', icon: 'M', content: '# Meeting Notes\n\nDate: \nAttendees: \n\n## Agenda\n\n## Discussion\n\n## Action Items\n\n## Next Steps\n' },
    { id: 'hypothesis', name: 'Hypothesis', icon: 'H', content: '# Research Hypothesis\n\n## Statement\n\n## Background\n\n## Variables\n- Independent: \n- Dependent: \n- Control: \n\n## Expected Outcome\n\n## Methodology\n' },
    { id: 'critique', name: 'Paper Critique', icon: 'P', content: '# Paper Critique\n\nTitle: \nAuthor(s): \nYear: \n\n## Summary\n\n## Strengths\n\n## Weaknesses\n\n## Relevance to My Work\n\n## Rating: /5\n' },
    { id: 'fieldwork', name: 'Fieldwork', icon: 'F', content: '# Field Notes\n\nDate: \nLocation: \n\n## Observations\n\n## Interviews/Interactions\n\n## Key Themes\n\n## Follow-up Actions\n' },
]

// §6.4: Revision history
interface Revision {
    id: string
    noteId: string
    content: string
    timestamp: number
}

function loadRevisions(): Revision[] {
    try { return JSON.parse(localStorage.getItem('edith_note_revisions') || '[]') } catch { return [] }
}
function saveRevision(rev: Revision) {
    try {
        const revs = loadRevisions()
        revs.push(rev)
        // Keep last 50 revisions
        localStorage.setItem('edith_note_revisions', JSON.stringify(revs.slice(-50)))
    } catch { /* offline fallback */ }
}

// §6.5: Tag auto-suggestion
function getAllTags(notes: Note[]): string[] {
    const tags = new Set<string>()
    notes.forEach(n => n.tags?.forEach(t => tags.add(t)))
    return [...tags].sort()
}

// §SENSORY: Ghost Drafting — speculative text from shadow_drafter
function GhostDraftOverlay({ activeNote, onAccept }: { activeNote: string; onAccept?: (text: string) => void }) {
    const [ghostText, setGhostText] = useState<string | null>(null)
    const [accepted, setAccepted] = useState(false)
    const [dismissed, setDismissed] = useState(false)

    useEffect(() => {
        if (!activeNote || activeNote.length < 50) return
        let cancelled = false
        const timer = setTimeout(async () => {
            try {
                const res = await fetch('/api/shadow/draft', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ context: activeNote, style: 'academic' }),
                })
                if (cancelled) return
                const data = await res.json()
                if (data.draft) {
                    setGhostText(`${data.draft} [Tab to accept]`)
                    setDismissed(false)
                }
            } catch {
                // Fallback: local heuristic
                const sentences = activeNote.split(/[.!?]/).filter(s => s.trim())
                const lastSentence = sentences[sentences.length - 1]?.trim()
                if (lastSentence && lastSentence.length > 20) {
                    setGhostText(`Furthermore, the evidence suggests that ${lastSentence.toLowerCase().slice(0, 40)}... [Tab to accept]`)
                    setDismissed(false)
                }
            }
        }, 2000)
        return () => { cancelled = true; clearTimeout(timer) }
    }, [activeNote])

    useEffect(() => {
        const handleTab = (e: KeyboardEvent) => {
            if (e.key === 'Tab' && ghostText) {
                e.preventDefault()
                setAccepted(true)
                onAccept?.(ghostText.replace(' [Tab to accept]', ''))
                setTimeout(() => { setAccepted(false); setGhostText(null) }, 300)
            }
        }
        window.addEventListener('keydown', handleTab)
        return () => window.removeEventListener('keydown', handleTab)
    }, [ghostText, onAccept])

    // §TOUCH-7: Swipe to dismiss/accept ghost drafts
    const swipe = useSwipeDismiss(
        () => {
            // Swipe-left: dismiss
            setDismissed(true)
            setTimeout(() => { setGhostText(null); setDismissed(false) }, 300)
        },
        () => {
            // Swipe-right: accept
            setAccepted(true)
            onAccept?.(ghostText?.replace(' [Tab to accept]', '') || '')
            setTimeout(() => { setAccepted(false); setGhostText(null) }, 300)
        },
        80,
    )

    // §TOUCH-7: Double-tap to accept + export to Notion
    const dblTap = useDoubleTap(() => {
        if (!ghostText) return
        setAccepted(true)
        const cleanText = ghostText.replace(' [Tab to accept]', '')
        onAccept?.(cleanText)
        fetch('/api/export/notion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content: cleanText, title: 'Ghost Draft' }),
        }).catch(() => { /* offline */ })
        setTimeout(() => { setAccepted(false); setGhostText(null) }, 300)
    })

    if (!ghostText || dismissed) return null
    return (
        <div
            className={`ghost-draft-container ${accepted ? 'spring-snap' : ''}`}
            style={{
                transform: swipe.swiping ? `translateX(${swipe.offset}px)` : undefined,
                opacity: swipe.swiping ? 1 - Math.abs(swipe.offset) / 200 : 1,
                transition: swipe.swiping ? 'none' : 'transform 0.3s ease, opacity 0.3s ease',
                touchAction: 'pan-y',
                cursor: 'grab',
            }}
            onPointerDown={(e) => { swipe.onPointerDown(e); dblTap.onPointerDown() }}
            onPointerMove={swipe.onPointerMove}
            onPointerUp={swipe.onPointerUp}
        >
            <div className="ghost-draft-text">{ghostText}</div>
            <div className="ghost-draft-accept-hint">Tab or swipe → to accept · swipe ← to dismiss · double-tap for Notion</div>
        </div>
    )
}

export default function NotesPanel() {
    usePanelTracker('Notes')

    // §LAUNCH: Version history
    const [versionHistory, setVersionHistory] = useState<{ timestamp: string; content: string }[]>([])
    const [showVersions, setShowVersions] = useState(false)
    // §LAUNCH: AI outline generation
    const [generatingOutline, setGeneratingOutline] = useState(false)
    // §LAUNCH: Paper backlinks via [[ trigger
    const [backlinkSuggestions, setBacklinkSuggestions] = useState<string[]>([])
    // §LAUNCH: Obsidian export
    const exportToObsidian = useCallback((content: string, title: string) => {
        const md = `---\ntags: [edith-export]\ndate: ${new Date().toISOString().split('T')[0]}\n---\n\n${content}`
        const blob = new Blob([md], { type: 'text/markdown' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a'); a.href = url; a.download = `${title || 'note'}.md`; a.click()
        URL.revokeObjectURL(url)
    }, [])
    const { exportJSON, exportCSV } = useExport()
    const [notes, setNotes] = useState<Note[]>([])
    const [loading, setLoading] = useState(true)
    const [editingNote, setEditingNote] = useState<Note | null>(null)
    const [title, setTitle] = useState('')
    const [content, setContent] = useState('')
    const [tagInput, setTagInput] = useState('')
    const [tags, setTags] = useState<string[]>([])
    const [filter, setFilter] = useState<'all' | 'draft' | 'committed'>('all')
    const [search, setSearch] = useState('')
    const [sortBy, setSortBy] = useState<'updated' | 'created' | 'title'>('updated')
    const [expandedNote, setExpandedNote] = useState<string | null>(null)
    const contentRef = useRef<HTMLTextAreaElement>(null)
    const selection = useEdithStore(s => s.selection)

    // §6.1: Template selector
    const [showTemplates, setShowTemplates] = useState(false)

    // §6.3: Markdown preview toggle
    const [showPreview, setShowPreview] = useState(false)

    // §6.4: Revision history
    const [showRevisions, setShowRevisions] = useState(false)
    const [revisions, setRevisions] = useState<Revision[]>([])

    // §6.5: Tag suggestions
    const [showTagSuggestions, setShowTagSuggestions] = useState(false)
    const allTags = useMemo(() => getAllTags(notes), [notes])
    const tagSuggestions = useMemo(() => {
        if (!tagInput.trim()) return allTags.filter(t => !tags.includes(t)).slice(0, 5)
        return allTags.filter(t => t.toLowerCase().includes(tagInput.toLowerCase()) && !tags.includes(t)).slice(0, 5)
    }, [tagInput, allTags, tags])

    // §6.7: Auto-save timer
    const autoSaveTimer = useRef<number | null>(null)
    const [lastAutoSave, setLastAutoSave] = useState<number | null>(null)
    const setActiveTab = useEdithStore(s => s.setActiveTab)
    // §NEW: Notes tools
    const [noteToolLoading, setNoteToolLoading] = useState<string | null>(null)
    const [noteToolResult, setNoteToolResult] = useState<string | null>(null)

    // §6.8: Note linking
    const [showLinkPicker, setShowLinkPicker] = useState(false)
    const [linkedNotes, setLinkedNotes] = useState<string[]>([])

    // §6.10: Bulk actions
    const [selectedNotes, setSelectedNotes] = useState<Set<string>>(new Set())

    const fetchNotes = useCallback(async () => {
        setLoading(true)
        try {
            const res = await fetch('/api/notes')
            const data = await res.json()
            setNotes(data.notes || [])
        } catch { /* */ }
        setLoading(false)
    }, [])

    useEffect(() => { fetchNotes() }, [fetchNotes])

    // §6.7: Auto-save with debounce
    useEffect(() => {
        if (!editingNote || !content.trim()) return
        if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current)
        autoSaveTimer.current = window.setTimeout(() => {
            // Save revision before auto-saving
            saveRevision({ id: `rev-${Date.now()}`, noteId: editingNote.id, content, timestamp: Date.now() })
            setLastAutoSave(Date.now())
        }, 5000)
        return () => { if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current) }
    }, [content, editingNote])

    const saveNote = async () => {
        const body: Record<string, unknown> = {
            title: title || 'Untitled Note',
            content,
            tags,
        }
        if (editingNote) {
            body.id = editingNote.id
            // §6.4: Save revision
            saveRevision({ id: `rev-${Date.now()}`, noteId: editingNote.id, content: editingNote.content, timestamp: Date.now() })
        }
        if (selection?.id) {
            body.linked_doc = selection.id
        }
        // §6.8: Include linked notes
        if (linkedNotes.length > 0) {
            body.linked_notes = linkedNotes
        }

        await fetch('/api/notes/draft', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        })
        resetEditor()
        fetchNotes()
    }

    const commitNote = async (id: string) => {
        await fetch('/api/notes/commit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id }),
        })
        fetchNotes()
    }

    const deleteNote = async (id: string) => {
        if (!confirm('Delete this note?')) return
        await fetch(`/api/notes/${id}`, { method: 'DELETE' })
        fetchNotes()
    }

    const startEdit = (note: Note) => {
        setEditingNote(note)
        setTitle(note.title)
        setContent(note.content)
        setTags(note.tags || [])
        setRevisions(loadRevisions().filter(r => r.noteId === note.id))
        contentRef.current?.focus()
    }

    const resetEditor = () => {
        setEditingNote(null)
        setTitle('')
        setContent('')
        setTags([])
        setTagInput('')
        setLinkedNotes([])
        setShowRevisions(false)
    }

    // §6.1: Apply template
    const applyTemplate = (template: typeof NOTE_TEMPLATES[number]) => {
        setTitle(template.name === 'Blank' ? '' : template.name)
        setContent(template.content)
        setShowTemplates(false)
        contentRef.current?.focus()
    }

    const addTag = (tag?: string) => {
        const t = (tag || tagInput).trim()
        if (t && !tags.includes(t)) {
            setTags([...tags, t])
        }
        setTagInput('')
        setShowTagSuggestions(false)
    }

    const removeTag = (tag: string) => {
        setTags(tags.filter(t => t !== tag))
    }

    const handleTagKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault()
            addTag()
        }
    }

    const handleContentKeyDown = (e: React.KeyboardEvent) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault()
            if (content.trim()) saveNote()
        }
        // §6.9: Keyboard shortcuts
        if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
            e.preventDefault()
            setShowPreview(!showPreview)
        }
    }

    const exportNote = (note: Note, format: 'md' | 'txt' = 'md') => {
        let text: string
        if (format === 'md') {
            text = `# ${note.title}\n\n${note.content}\n\n---\nStatus: ${note.status}\nTags: ${note.tags.join(', ') || 'none'}\nCreated: ${note.created}\nUpdated: ${note.updated}`
        } else {
            text = `${note.title}\n${'='.repeat(note.title.length)}\n\n${note.content}\n\nStatus: ${note.status}\nTags: ${note.tags.join(', ') || 'none'}`
        }
        navigator.clipboard.writeText(text)
    }

    // §6.10: Bulk operations
    const bulkExport = () => {
        const selected = notes.filter(n => selectedNotes.has(n.id))
        const combined = selected.map(n => `# ${n.title}\n\n${n.content}`).join('\n\n---\n\n')
        navigator.clipboard.writeText(combined)
    }

    // §NEW: Note tool handlers
    const noteAskWinnie = () => {
        if (!content.trim()) return
        useEdithStore.getState().addMessage({
            id: `msg-note-${Date.now()}`, role: 'user',
            content: `[Re: ${title || 'Note'}] ${content.slice(0, 500)}`,
            timestamp: Date.now(),
        })
        setActiveTab('chat')
    }
    const noteDiary = async () => {
        setNoteToolLoading('diary')
        try { await fetch('/api/diary', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: title || 'Note', content: content.slice(0, 500), tags: ['note', ...tags] }) }); setNoteToolResult('Saved to diary!') } catch { setNoteToolResult('Diary unavailable') }
        setNoteToolLoading(null)
    }
    const noteConfidence = async () => {
        setNoteToolLoading('confidence')
        try { const r = await fetch('/api/paragraph-confidence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: content }) }); const d = await r.json(); const avg = d.paragraphs?.reduce((a: number, p: { confidence?: number }) => a + (p.confidence || 0), 0) / (d.paragraphs?.length || 1); setNoteToolResult(`Confidence: ${(avg * 100).toFixed(0)}%`) } catch { setNoteToolResult('Confidence unavailable') }
        setNoteToolLoading(null)
    }
    const noteExportLatex = async () => {
        setNoteToolLoading('latex')
        try { const r = await fetch('/api/export/latex', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content, title }) }); if (r.ok) { const b = await r.blob(); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = `${(title || 'note').slice(0, 20)}.tex`; a.click() } } catch { /* offline fallback */ }
        setNoteToolLoading(null)
    }
    const noteExportWord = async () => {
        setNoteToolLoading('word')
        try { const r = await fetch('/api/export/word', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content, title }) }); if (r.ok) { const b = await r.blob(); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = `${(title || 'note').slice(0, 20)}.docx`; a.click() } } catch { /* offline fallback */ }
        setNoteToolLoading(null)
    }
    const noteBibliography = async () => {
        setNoteToolLoading('bib')
        try { const r = await fetch('/api/bibliography', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: content }) }); const d = await r.json(); navigator.clipboard.writeText(d.bibliography || d.bibtex || ''); setNoteToolResult('Bibliography copied!') } catch { setNoteToolResult('Bibliography unavailable') }
        setNoteToolLoading(null)
    }
    const noteContradictions = async () => {
        setNoteToolLoading('contradictions')
        try { const r = await fetch('/api/contradictions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: content }) }); const d = await r.json(); setNoteToolResult(d.contradictions?.length > 0 ? `Found ${d.contradictions.length} contradictions` : 'No contradictions') } catch { setNoteToolResult('Check unavailable') }
        setNoteToolLoading(null)
    }
    const noteFreshness = async () => {
        setNoteToolLoading('freshness')
        try { const r = await fetch('/api/source-freshness', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: content.slice(0, 200) }) }); const d = await r.json(); setNoteToolResult(d.stale_sources?.length > 0 ? `${d.stale_sources.length} stale sources` : 'All sources current') } catch { setNoteToolResult('Check unavailable') }
        setNoteToolLoading(null)
    }
    const noteImportChat = async () => {
        setNoteToolLoading('import')
        try { const r = await fetch('/api/search?q=' + encodeURIComponent(title || 'research') + '&limit=3'); const d = await r.json(); if (d.results?.length > 0) { setContent(prev => prev + '\n\n---\n' + d.results.map((r: { title?: string; text?: string }) => `- ${r.title || r.text?.slice(0, 80)}`).join('\n')); setNoteToolResult(`Imported ${d.results.length} snippets`) } else { setNoteToolResult('No matching snippets') } } catch { setNoteToolResult('Import unavailable') }
        setNoteToolLoading(null)
    }
    const noteReadList = async () => {
        setNoteToolLoading('readlist')
        try { const r = await fetch('/api/reading-list', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: title || content.slice(0, 100), limit: 5 }) }); const d = await r.json(); setNoteToolResult(d.reading_list || 'Reading list created') } catch { setNoteToolResult('Unavailable') }
        setNoteToolLoading(null)
    }

    const bulkDelete = async () => {
        if (!confirm(`Delete ${selectedNotes.size} notes?`)) return
        for (const id of selectedNotes) {
            await fetch(`/api/notes/${id}`, { method: 'DELETE' })
        }
        setSelectedNotes(new Set())
        fetchNotes()
    }

    // §6.6: Render simple markdown preview (with XSS sanitization)
    const renderPreview = (text: string) => {
        // Escape HTML entities to sanitize content for safe preview rendering
        const escaped = text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
        // Then apply safe markdown transforms on escaped content
        return escaped
            .replace(/^# (.+)$/gm, '<h1>$1</h1>')
            .replace(/^## (.+)$/gm, '<h2>$1</h2>')
            .replace(/^### (.+)$/gm, '<h3>$1</h3>')
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.+?)\*/g, '<em>$1</em>')
            .replace(/^- (.+)$/gm, '<li>$1</li>')
            .replace(/\n/g, '<br>')
    }

    // §6.4: Restore revision
    const restoreRevision = (rev: Revision) => {
        setContent(rev.content)
        setShowRevisions(false)
    }

    const wordCount = content.split(/\s+/).filter(Boolean).length
    const readTime = Math.max(1, Math.ceil(wordCount / 200))

    // Snippets sidebar filter
    const [snippetFilter, setSnippetFilter] = useState<'all' | 'quotes' | 'images' | 'data'>('all')
    const [snippetSearch, setSnippetSearch] = useState('')

    const SNIPPET_CARDS: { type: string; label: string; color: string; icon: string; text: string; metric?: string; tags?: string[] }[] = notes.length > 0
        ? notes.slice(0, 5).map(n => ({
            type: n.tags.includes('data') ? 'data' : n.tags.includes('quote') ? 'quote' : 'data',
            label: n.title.slice(0, 25),
            color: n.status === 'committed' ? '#15803d' : '#2563eb',
            icon: n.tags[0] || 'note',
            text: n.content.slice(0, 120),
            tags: n.tags,
        }))
        : [
            { type: 'quote', label: 'No snippets yet', color: '#6b7280', icon: 'note', text: 'Create your first note to see snippets here.' },
        ]

    const filteredSnippets = SNIPPET_CARDS.filter(s => {
        if (snippetFilter !== 'all' && s.type !== snippetFilter) return false
        if (snippetSearch && !s.text.toLowerCase().includes(snippetSearch.toLowerCase()) && !s.label.toLowerCase().includes(snippetSearch.toLowerCase())) return false
        return true
    })

    return (
        <div role="region" data-panel-id="notes" aria-label="Notes" className="synthesis-canvas">
            {/* Top Bar */}
            <div className="synthesis-topbar">
                <div className="synthesis-topbar__left">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M12 8v4l2 2" /></svg>
                    <span className="synthesis-topbar__brand">Synthesis</span>
                    <span className="synthesis-topbar__sep">/</span>
                    <span>Workspace</span>
                    <span className="synthesis-topbar__sep">/</span>
                    <span className="synthesis-topbar__doc">{title || 'Untitled Synthesis'}</span>
                </div>
                <div className="synthesis-topbar__right">
                    <div className="synthesis-topbar__toggle">
                        <button className={`synthesis-topbar__mode ${!showPreview ? 'synthesis-topbar__mode--active' : ''}`} onClick={() => setShowPreview(false)}>Markdown</button>
                        <button className={`synthesis-topbar__mode ${showPreview ? 'synthesis-topbar__mode--active' : ''}`} onClick={() => setShowPreview(true)}>Preview</button>
                    </div>
                    <button className="synthesis-topbar__icon-btn" title="History" onClick={() => {
                        if (editingNote) {
                            setRevisions(loadRevisions().filter(r => r.noteId === editingNote.id))
                            setShowRevisions(!showRevisions)
                        }
                    }}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
                    </button>
                    <button className="synthesis-topbar__icon-btn" title="Share">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" /></svg>
                    </button>
                    <button className="synthesis-topbar__publish" onClick={saveNote} disabled={!content.trim()}>
                        {editingNote ? 'Update' : 'Publish'}
                    </button>
                </div>
                {/* §NEW: Research tools */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, padding: '4px 16px', fontSize: 10 }}>
                    <button onClick={noteAskWinnie} disabled={!content.trim()} style={{ padding: '2px 6px', border: '1px solid var(--border-primary)', borderRadius: 4, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 10 }}> Winnie</button>
                    <button onClick={noteDiary} disabled={noteToolLoading === 'diary'} style={{ padding: '2px 6px', border: '1px solid var(--border-primary)', borderRadius: 4, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 10 }}>{noteToolLoading === 'diary' ? '...' : ' Diary'}</button>
                    <button onClick={noteConfidence} disabled={noteToolLoading === 'confidence'} style={{ padding: '2px 6px', border: '1px solid var(--border-primary)', borderRadius: 4, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 10 }}>{noteToolLoading === 'confidence' ? '...' : ' Check'}</button>
                    <button onClick={noteExportLatex} disabled={noteToolLoading === 'latex'} style={{ padding: '2px 6px', border: '1px solid var(--border-primary)', borderRadius: 4, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 10 }}>.tex</button>
                    <button onClick={noteExportWord} disabled={noteToolLoading === 'word'} style={{ padding: '2px 6px', border: '1px solid var(--border-primary)', borderRadius: 4, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 10 }}>.docx</button>
                    <button onClick={noteBibliography} disabled={noteToolLoading === 'bib'} style={{ padding: '2px 6px', border: '1px solid var(--border-primary)', borderRadius: 4, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 10 }}> Bib</button>
                    <button onClick={noteContradictions} disabled={noteToolLoading === 'contradictions'} style={{ padding: '2px 6px', border: '1px solid var(--border-primary)', borderRadius: 4, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 10 }}> Contradict</button>
                    <button onClick={noteFreshness} disabled={noteToolLoading === 'freshness'} style={{ padding: '2px 6px', border: '1px solid var(--border-primary)', borderRadius: 4, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 10 }}> Fresh</button>
                    <button onClick={noteImportChat} disabled={noteToolLoading === 'import'} style={{ padding: '2px 6px', border: '1px solid var(--border-primary)', borderRadius: 4, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 10 }}> Import</button>
                    <button onClick={noteReadList} disabled={noteToolLoading === 'readlist'} style={{ padding: '2px 6px', border: '1px solid var(--border-primary)', borderRadius: 4, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 10 }}> ReadList</button>
                    {noteToolResult && <span style={{ padding: '2px 6px', background: 'var(--bg-secondary)', borderRadius: 4, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{noteToolResult} <button onClick={() => setNoteToolResult(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', fontSize: 10 }}>×</button></span>}
                </div>
            </div>

            <div className="synthesis-body">
                {/* Center: Editor */}
                <div className="synthesis-editor">
                    <input
                        className="synthesis-editor__title"
                        placeholder="Untitled Synthesis"
                        value={title}
                        onChange={e => setTitle(e.target.value)}
                    />

                    {/* Formatting Toolbar */}
                    <div className="synthesis-toolbar">
                        <button className="synthesis-toolbar__btn" title="Bold"><strong>B</strong></button>
                        <button className="synthesis-toolbar__btn" title="Italic"><em>I</em></button>
                        <button className="synthesis-toolbar__btn" title="List">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" /></svg>
                        </button>
                        <span className="synthesis-toolbar__divider" />
                        <button className="synthesis-toolbar__btn" title="Link">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>
                        </button>
                        <button className="synthesis-toolbar__btn" title="Image">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></svg>
                        </button>
                        <button className="synthesis-toolbar__btn" title="Code">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></svg>
                        </button>
                        <span className="synthesis-toolbar__divider" />
                        <button className="synthesis-toolbar__synthesize" title="AI Synthesize">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10" /></svg>
                            Synthesize
                        </button>
                    </div>

                    {/* Content Area */}
                    <div className="synthesis-editor__content">
                        {showPreview ? (
                            <div className="synthesis-editor__preview"
                                style={{ whiteSpace: 'pre-wrap' }}
                            >{renderPreview(content)}</div>
                        ) : (
                            <textarea
                                ref={contentRef}
                                className="synthesis-editor__textarea"
                                placeholder="Start writing your synthesis... The canvas supports markdown formatting."
                                value={content}
                                onChange={e => setContent(e.target.value)}
                                onKeyDown={handleContentKeyDown}
                            />
                        )}
                    </div>

                    {/* Revision history */}
                    {showRevisions && (
                        <div className="synthesis-revisions">
                            <div className="synthesis-revisions__title">Revision History</div>
                            {revisions.length === 0 ? (
                                <div className="synthesis-revisions__empty">No local revisions yet</div>
                            ) : (
                                revisions.slice().reverse().map(rev => (
                                    <div key={rev.id} className="synthesis-revisions__item">
                                        <span>{new Date(rev.timestamp).toLocaleDateString()} {new Date(rev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                        <button onClick={() => restoreRevision(rev)}>Restore</button>
                                    </div>
                                ))
                            )}
                            {/* §AUTOPILOT #7: Backend-synced version history */}
                            <div className="synthesis-revisions__title" style={{ marginTop: 12, fontSize: 11, opacity: 0.7 }}>
                                Server Versions
                            </div>
                            {versionHistory.length === 0 ? (
                                <div className="synthesis-revisions__empty" style={{ fontSize: 11 }}>
                                    No server snapshots — save a version to see it here
                                </div>
                            ) : (
                                versionHistory.slice().reverse().map((v, i) => (
                                    <div key={i} className="synthesis-revisions__item" style={{ fontSize: 11 }}>
                                        <span>{v.timestamp}</span>
                                        <div style={{ display: 'flex', gap: 4 }}>
                                            <button style={{ fontSize: 10 }} onClick={() => {
                                                setContent(v.content)
                                                setShowRevisions(false)
                                            }}>Restore</button>
                                        </div>
                                    </div>
                                ))
                            )}
                            <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
                                <button
                                    className="synthesis-revisions__item"
                                    style={{ fontSize: 10, padding: '3px 8px', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 4, background: 'rgba(255,255,255,0.05)', color: '#c0c0c0', cursor: 'pointer', width: '100%', textAlign: 'center' }}
                                    onClick={async () => {
                                        if (!content.trim()) return
                                        try {
                                            await fetch('/api/notes/version-save', {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ text: content, label: title || 'untitled' }),
                                            })
                                            const r = await fetch('/api/notes/version-history')
                                            const d = await r.json()
                                            if (d.versions) setVersionHistory(d.versions.map((v: any) => ({
                                                timestamp: v.date || new Date(v.timestamp * 1000).toLocaleString(),
                                                content: v.text || '',
                                            })))
                                        } catch { /* offline */ }
                                    }}
                                >Save Version to Server</button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Right: Snippets Library */}
                <aside className="snippets-sidebar">
                    <div className="snippets-sidebar__header">
                        <span className="snippets-sidebar__title">Snippets Library</span>
                        <button className="snippets-sidebar__add" title="Add snippet">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
                        </button>
                    </div>

                    <div className="snippets-sidebar__search">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
                        <input
                            placeholder="Search research notes..."
                            value={snippetSearch}
                            onChange={e => setSnippetSearch(e.target.value)}
                        />
                    </div>

                    <div className="snippets-sidebar__tabs">
                        {(['all', 'quotes', 'images', 'data'] as const).map(tab => (
                            <button
                                key={tab}
                                className={`snippets-sidebar__tab ${snippetFilter === tab ? 'snippets-sidebar__tab--active' : ''}`}
                                onClick={() => setSnippetFilter(tab)}
                            >
                                {tab.charAt(0).toUpperCase() + tab.slice(1)}
                            </button>
                        ))}
                    </div>

                    <div className="snippets-sidebar__cards">
                        {filteredSnippets.map((card, i) => (
                            <div key={i} className="snippet-card" style={{ borderLeft: `3px solid ${card.color}` }}>
                                <div className="snippet-card__label" style={{ color: card.color }}>
                                    {card.icon === 'quote' && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>}
                                    {card.icon === 'chart' && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></svg>}
                                    {card.icon === 'bench' && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 20V10" /><path d="M12 20V4" /><path d="M6 20v-6" /></svg>}
                                    {card.icon === 'note' && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>}
                                    {card.icon === 'link' && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>}
                                    <span>{card.label}</span>
                                </div>
                                <div className="snippet-card__text">
                                    {card.icon === 'quote' ? <em>{card.text}</em> : card.text}
                                </div>
                                {card.metric && (
                                    <div className="snippet-card__metric">
                                        <span>{card.metric}</span>
                                        <div className="snippet-card__bar"><div className="snippet-card__bar-fill" /></div>
                                    </div>
                                )}
                                {card.tags && (
                                    <div className="snippet-card__tags">
                                        {card.tags.map(t => <span key={t} className="snippet-card__tag">{t}</span>)}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>

                    <button className="snippets-sidebar__import">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>
                        Import Sources
                    </button>
                </aside>
            </div>

            {/* Footer */}
            <div className="synthesis-footer">
                <span className="synthesis-footer__stat">{wordCount} Words</span>
                <span className="synthesis-footer__stat">{readTime} Min Read</span>
                <div style={{ flex: 1 }} />
                <span className="synthesis-footer__sync">
                    <svg width="8" height="8" viewBox="0 0 8 8"><circle cx="4" cy="4" r="4" fill="#15803d" /></svg>
                    Synced to Cloud
                </span>
            </div>
        </div>
    )
}
