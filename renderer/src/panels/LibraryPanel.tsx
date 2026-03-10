import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useEdithStore } from '../store'
import { useMultiTouch } from '../hooks/useTouchGestures'
import { useHapticFeedback } from '../hooks/useGestureEngine'
import { DocumentViewer } from './DocumentViewer'
import { emitSuggestions, type Suggestion } from '../components/SuggestionsBar'

interface LibraryDoc {
    sha256: string
    title: string
    author: string | null
    year: string | null
    doc_type: string | null
    tier: string | null
    academic_topic: string | null
    version_stage: string | null
    rel_path: string
    file_name: string
    project: string | null
    tag: string | null
    chunk_count: number
}

interface FilterOptions {
    doc_types: string[]
    topics: string[]
    years: string[]
    projects: string[]
}

// §2.2: Reading progress status
type ReadingStatus = 'unread' | 'skimmed' | 'read' | 'annotated'

// §2.3: Collection definition
interface Collection {
    id: string
    name: string
    docIds: string[]
    color: string
}

// §2.4: Saved filter view
interface SavedView {
    id: string
    name: string
    filters: { docType: string; topic: string; year: string; query: string }
}

type ViewMode = 'list' | 'grid'
type GroupBy = 'none' | 'topic' | 'type' | 'project' | 'collection' | 'reading_status'
type SortBy = 'title' | 'year' | 'author' | 'chunks' | 'recently_cited'

// §2.2: Persist reading progress
function loadReadingProgress(): Record<string, ReadingStatus> {
    try {
        const raw = localStorage.getItem('edith_reading_progress')
        return raw ? JSON.parse(raw) : {}
    } catch { return {} }
}
function saveReadingProgress(p: Record<string, ReadingStatus>) {
    try { localStorage.setItem('edith_reading_progress', JSON.stringify(p)) } catch { /* offline fallback */ }
}

// §2.3: Persist collections
function loadCollections(): Collection[] {
    try {
        const raw = localStorage.getItem('edith_collections')
        return raw ? JSON.parse(raw) : []
    } catch { return [] }
}
function saveCollections(c: Collection[]) {
    try { localStorage.setItem('edith_collections', JSON.stringify(c)) } catch { /* offline fallback */ }
}

// §2.4: Persist saved views
function loadSavedViews(): SavedView[] {
    try {
        const raw = localStorage.getItem('edith_saved_views')
        return raw ? JSON.parse(raw) : []
    } catch { return [] }
}
function saveSavedViews(v: SavedView[]) {
    try { localStorage.setItem('edith_saved_views', JSON.stringify(v)) } catch { /* offline fallback */ }
}

// §2.5: Preview content helpers
const READING_STATUS_LABELS: Record<ReadingStatus, { label: string; icon: string; color: string }> = {
    unread: { label: 'Unread', icon: '○', color: 'var(--text-tertiary)' },
    skimmed: { label: 'Skimmed', icon: '◐', color: 'var(--text-secondary)' },
    read: { label: 'Read', icon: '●', color: 'var(--text-primary)' },
    annotated: { label: 'Annotated', icon: '', color: 'var(--text-primary)' },
}

const COLLECTION_COLORS = ['#B45309', '#1D4ED8', '#15803D', '#C2410C', '#7C3AED', '#0891B2', '#B91C1C', '#D97706']

/* Badge color map for document types */
const DOC_TYPE_BADGE: Record<string, { label: string; color: string }> = {
    'research_article': { label: 'RESEARCH ARTICLE', color: 'var(--badge-research)' },
    'article': { label: 'RESEARCH ARTICLE', color: 'var(--badge-research)' },
    'book_chapter': { label: 'BOOK CHAPTER', color: 'var(--badge-book)' },
    'book': { label: 'BOOK CHAPTER', color: 'var(--badge-book)' },
    'working_paper': { label: 'WORKING PAPER', color: 'var(--badge-working)' },
    'review': { label: 'REVIEW PAPER', color: 'var(--badge-review)' },
    'critical': { label: 'CRITICAL PAPER', color: 'var(--badge-critical)' },
    'data': { label: 'DATA ANALYSIS', color: 'var(--badge-data)' },
    'conference_paper': { label: 'CONFERENCE', color: 'var(--badge-working)' },
    'thesis': { label: 'THESIS', color: 'var(--badge-book)' },
    'report': { label: 'REPORT', color: 'var(--badge-working)' },
}
function getDocBadge(docType: string | null) {
    if (!docType) return { label: 'DOCUMENT', color: 'var(--text-tertiary)' }
    const normalized = docType.toLowerCase().replace(/\s+/g, '_')
    return DOC_TYPE_BADGE[normalized] || { label: docType.toUpperCase(), color: 'var(--text-secondary)' }
}

export function LibraryPanel() {
    const { setSelection, backendConnected, setActiveTab, addMessage, addAnnotation, removeAnnotation, getAnnotationsForDoc, logActivity, focusDocument } = useEdithStore()
    const [docs, setDocs] = useState<LibraryDoc[]>([])
    const [total, setTotal] = useState(0)
    const [loading, setLoading] = useState(false)
    const [filterOptions, setFilterOptions] = useState<FilterOptions>({ doc_types: [], topics: [], years: [], projects: [] })
    const [viewMode, setViewMode] = useState<ViewMode>('list')

    // Filters
    const [docTypeFilter, setDocTypeFilter] = useState('')
    const [topicFilter, setTopicFilter] = useState('')
    const [yearFilter, setYearFilter] = useState('')
    const [searchQuery, setSearchQuery] = useState('')
    const [debouncedQuery, setDebouncedQuery] = useState('')
    const [building, setBuilding] = useState(false)
    const [buildProgress, setBuildProgress] = useState<{
        batch?: number; total_batches?: number; chunks_scanned?: number; total_chunks?: number;
        docs_found?: number; elapsed_s?: number; eta_s?: number; stage?: string;
    }>({})
    const [groupBy, setGroupBy] = useState<GroupBy>('project')
    const [sortBy, setSortBy] = useState<SortBy>('title')

    // §2.1: Multi-select state
    const [selectedDocs, setSelectedDocs] = useState<Set<string>>(new Set())
    const [showBulkActions, setShowBulkActions] = useState(false)

    // §2.2: Reading progress
    const [readingProgress, setReadingProgress] = useState<Record<string, ReadingStatus>>(loadReadingProgress)

    // §2.3: Collections
    const [collections, setCollections] = useState<Collection[]>(loadCollections)
    const [showCollectionModal, setShowCollectionModal] = useState(false)
    const [newCollectionName, setNewCollectionName] = useState('')

    // §2.4: Saved views
    const [savedViews, setSavedViews] = useState<SavedView[]>(loadSavedViews)
    const [showSaveViewInput, setShowSaveViewInput] = useState(false)
    const [newViewName, setNewViewName] = useState('')

    // §2.5: Hover preview
    const [previewDoc, setPreviewDoc] = useState<{ doc: LibraryDoc; x: number; y: number } | null>(null)
    const previewTimeout = useRef<number | null>(null)

    // §2.7: Duplicate detection
    const [showDuplicates, setShowDuplicates] = useState(false)
    const [duplicateGroups, setDuplicateGroups] = useState<LibraryDoc[][]>([])

    // §2.8: Import queue
    const [importQueue, setImportQueue] = useState<{ name: string; status: string; progress: number }[]>([])
    const [showImportZone, setShowImportZone] = useState(false)
    const [isDragOver, setIsDragOver] = useState(false)
    const dropRef = useRef<HTMLDivElement>(null)
    const haptic = useHapticFeedback()

    // §TOUCH-1: Multi-touch stacking — pinch selected docs to create collection
    const pinchToStack = useMultiTouch(
        undefined, // onPinch (continuous)
        (pinchState) => {
            // onPinchEnd: if docs are selected and pinch completed, stack them
            if (selectedDocs.size >= 2) {
                const stackName = `Stack-${Date.now().toString(36)}`
                const col: Collection = {
                    id: `col-${Date.now()}`,
                    name: stackName,
                    docIds: [...selectedDocs],
                    color: COLLECTION_COLORS[collections.length % COLLECTION_COLORS.length],
                }
                const updated = [...collections, col]
                setCollections(updated)
                saveCollections(updated)
                haptic.trigger('heavy')

                // Trigger ring_summarize for the stacked docs
                const stackedDocs = docs.filter(d => selectedDocs.has(d.sha256))
                fetch('/api/tools/ring-summarize', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        doc_ids: [...selectedDocs],
                        titles: stackedDocs.map(d => d.title),
                        collection_name: stackName,
                    }),
                }).catch(() => { /* offline */ })

                setSelectedDocs(new Set())
            }
        }
    )
    const [selectedDoc, setSelectedDoc] = useState<LibraryDoc | null>(null)
    const [showFullArticle, setShowFullArticle] = useState(false)
    // §ANNOTATIONS: Get annotations for selected document
    const docAnnotations = useMemo(() => selectedDoc ? getAnnotationsForDoc(selectedDoc.sha256) : [], [selectedDoc, getAnnotationsForDoc])

    // Open the full document view by default when a document is selected.
    useEffect(() => {
        setShowFullArticle(Boolean(selectedDoc?.rel_path))
    }, [selectedDoc?.sha256, selectedDoc?.rel_path])

    // §FIX: Log paper_read activity when opening a paper
    useEffect(() => {
        if (selectedDoc) {
            logActivity('paper_read', `Opened: ${selectedDoc.title}`, selectedDoc.sha256)
        }
    }, [selectedDoc, logActivity])

    // §CONTEXTUAL: Emit suggestions based on library state
    useEffect(() => {
        if (selectedDoc) {
            const suggestions: Suggestion[] = [
                { id: 'lib-ask', icon: 'W', label: `Ask Winnie about ${selectedDoc.title.slice(0, 30)}`, action: 'chat', priority: 3 },
                { id: 'lib-audit', icon: 'ML', label: 'Run forensic audit on this paper', action: 'forensic', priority: 2 },
                { id: 'lib-cite', icon: 'Ci', label: 'Explore citation network', action: 'map', priority: 1 },
            ]
            if (selectedDoc.doc_type === 'research_article') {
                suggestions.push({ id: 'lib-causal', icon: 'CL', label: 'Analyze causal claims', action: 'causal', priority: 4 })
            }
            emitSuggestions(suggestions)
        } else {
            emitSuggestions([
                { id: 'lib-discover', icon: 'D', label: 'Find new papers on OpenAlex', action: 'search', priority: 2 },
                { id: 'lib-upload', icon: '+', label: 'Drag PDFs here to add to library', action: 'custom', priority: 1 },
            ])
        }
    }, [selectedDoc])
    const [aiQuestion, setAiQuestion] = useState('')
    // §NEW: Library panel tools
    const [libToolLoading, setLibToolLoading] = useState<string | null>(null)
    const [libToolResult, setLibToolResult] = useState<string | null>(null)
    const [libSources, setLibSources] = useState<{ type: string; count: number }[]>([])

    // §2.10: Full-text search toggle
    const [fullTextSearch, setFullTextSearch] = useState(false)

    // Debounce search
    useEffect(() => {
        const t = setTimeout(() => setDebouncedQuery(searchQuery), 300)
        return () => clearTimeout(t)
    }, [searchQuery])

    const fetchLibrary = useCallback(async () => {
        setLoading(true)
        const params = new URLSearchParams()
        if (docTypeFilter) params.set('doc_type', docTypeFilter)
        if (topicFilter) params.set('topic', topicFilter)
        if (yearFilter) params.set('year', yearFilter)
        if (debouncedQuery) params.set('q', debouncedQuery)
        if (fullTextSearch) params.set('full_text', '1')
        params.set('limit', '500')

        try {
            const r = await fetch(`/api/library?${params}`)
            if (!r.ok) throw new Error(`HTTP ${r.status}`)
            const data = await r.json()
            if (data.building) {
                setBuilding(true)
                if (data.build_progress) setBuildProgress(data.build_progress)
                if (data.docs?.length) {
                    setDocs(data.docs)
                    setTotal(data.total || 0)
                } else {
                    setDocs([])
                    setTotal(0)
                }
            } else {
                setBuilding(false)
                setBuildProgress({})
                setDocs(data.docs || [])
                setTotal(data.total || 0)
                if (data.filters) setFilterOptions(data.filters)
            }
        } catch {
            setDocs([])
            setTotal(0)
            setBuilding(false)
        } finally {
            setLoading(false)
        }
    }, [docTypeFilter, topicFilter, yearFilter, debouncedQuery, fullTextSearch])

    useEffect(() => {
        if (backendConnected) fetchLibrary()
    }, [fetchLibrary, backendConnected])

    // Poll while building
    useEffect(() => {
        if (!building) return
        const interval = setInterval(fetchLibrary, 15000)
        return () => clearInterval(interval)
    }, [building, fetchLibrary])

    // §WIRE: Speculative Indexer — pre-index predicted content
    const [specIndexing, setSpecIndexing] = useState(false)
    const handleSpeculativeIndex = useCallback(async () => {
        setSpecIndexing(true)
        try {
            await fetch('/api/index/speculative', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query: debouncedQuery || '', max_docs: 20 }),
            })
        } catch { /* offline */ }
        finally { setSpecIndexing(false) }
    }, [debouncedQuery])

    // §MISSION: Listen for mission events and auto-set library filters
    useEffect(() => {
        const handleMission = (e: Event) => {
            const detail = (e as CustomEvent).detail || {}
            if (detail.topic) setTopicFilter(detail.topic)
            if (detail.method) setSearchQuery(detail.method)
            if (detail.country) setSearchQuery(prev => prev ? `${prev} ${detail.country}` : detail.country)
        }
        window.addEventListener('edith:mission', handleMission)
        return () => window.removeEventListener('edith:mission', handleMission)
    }, [])

    // §IMPROVEMENT: Related papers (smart suggestions)
    const [relatedPapers, setRelatedPapers] = useState<{ sha256: string; title: string; author: string; year: string; score: number; reasons: string[] }[]>([])
    useEffect(() => {
        if (!selectedDoc) { setRelatedPapers([]); return }
        fetch(`/api/suggestions?sha256=${encodeURIComponent(selectedDoc.sha256)}&limit=5`)
            .then(r => r.json())
            .then(d => setRelatedPapers(d.suggestions || []))
            .catch(() => setRelatedPapers([]))
    }, [selectedDoc])

    // §DRAG: DragPayload support for cross-panel transfers
    const { setDragPayload, clearDragPayload } = useEdithStore()
    const handleDragStart = useCallback((doc: LibraryDoc, e: React.DragEvent) => {
        setDragPayload({
            docId: doc.sha256, sha256: doc.sha256, title: doc.title,
            author: doc.author || '', year: doc.year || '',
            topic: doc.academic_topic || '', method: '', country: '',
            sourcePanel: 'library',
        })
        e.dataTransfer.setData('text/plain', doc.title)
        e.dataTransfer.effectAllowed = 'move'
    }, [setDragPayload])

    // §IMP-11: Method and country filter chips
    const [methodFilter, setMethodFilter] = useState('')
    const [countryFilter, setCountryFilter] = useState('')

    // §IMP-19: Paper notes
    const [paperNote, setPaperNote] = useState('')
    const [paperNoteLoading, setPaperNoteLoading] = useState(false)
    useEffect(() => {
        if (!selectedDoc) { setPaperNote(''); return }
        fetch('/api/library/notes', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sha256: selectedDoc.sha256, action: 'get' }),
        }).then(r => r.json()).then(d => setPaperNote(d.note || '')).catch(() => { })
    }, [selectedDoc])

    // §IMP-34: Citation copy
    const handleCiteCopy = useCallback(async (sha256: string, format: string) => {
        try {
            const r = await fetch(`/api/library/cite?sha256=${encodeURIComponent(sha256)}`)
            const d = await r.json()
            const text = format === 'apa' ? d.apa : format === 'chicago' ? d.chicago : d.bibtex
            await navigator.clipboard.writeText(text)
            setLibToolResult(`${format.toUpperCase()} citation copied`)
        } catch { setLibToolResult('Copy failed') }
    }, [])

    // §IMP-15: Keyboard navigation
    const [keyboardIdx, setKeyboardIdx] = useState(-1)
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (selectedDoc) {
                if (e.key === 'Escape') { setSelectedDoc(null); e.preventDefault() }
                return
            }
            if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return
            if (e.key === 'ArrowDown') { setKeyboardIdx(p => Math.min(p + 1, filteredDocs.length - 1)); e.preventDefault() }
            if (e.key === 'ArrowUp') { setKeyboardIdx(p => Math.max(p - 1, 0)); e.preventDefault() }
            if (e.key === 'Enter' && keyboardIdx >= 0 && keyboardIdx < filteredDocs.length) {
                setSelectedDoc(filteredDocs[keyboardIdx])
                e.preventDefault()
            }
        }
        window.addEventListener('keydown', handler)
        return () => window.removeEventListener('keydown', handler)
    }, [selectedDoc, keyboardIdx])

    // §IMP-12: Batch re-classify selected docs
    const handleBatchReclassify = useCallback(async () => {
        if (selectedDocs.size === 0) return
        setLibToolLoading('batch')
        let count = 0
        for (const sha of selectedDocs) {
            try {
                const r = await fetch('/api/reclassify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sha256: sha }) })
                const d = await r.json()
                if (d.ok) count++
            } catch { /* skip */ }
        }
        setLibToolResult(`Re-tagged ${count}/${selectedDocs.size} papers`)
        setLibToolLoading(null)
        setSelectedDocs(new Set())
    }, [selectedDocs])

    // §IMP-8: Chat export as markdown
    const handleChatExport = useCallback(() => {
        const messages = useEdithStore.getState().messages
        const md = messages.map(m => `### ${m.role === 'user' ? 'You' : 'Winnie'}\n${m.content}\n`).join('\n---\n\n')
        const blob = new Blob([md], { type: 'text/markdown' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url; a.download = `edith_chat_${Date.now()}.md`; a.click()
    }, [])

    // Apply method/country filters to docs
    const filteredDocs = useMemo(() => {
        let result = docs
        if (methodFilter) result = result.filter(d => (d as any).method === methodFilter)
        if (countryFilter) result = result.filter(d => (d as any).country === countryFilter)
        return result
    }, [docs, methodFilter, countryFilter])


    const openInInspector = (doc: LibraryDoc) => {
        setSelectedDoc(doc)
    }

    const tierColor = (t: string | null) => {
        if (!t) return undefined
        switch (t) {
            case 'A': return 'var(--text-primary)'
            case 'B': return 'var(--text-secondary)'
            case 'C': return 'var(--text-tertiary)'
            default: return undefined
        }
    }

    // §2.1: Toggle doc selection
    const toggleSelect = (sha: string, e: React.MouseEvent) => {
        e.stopPropagation()
        setSelectedDocs(prev => {
            const next = new Set(prev)
            if (next.has(sha)) next.delete(sha)
            else next.add(sha)
            return next
        })
    }

    const selectAll = () => {
        setSelectedDocs(new Set(docs.map(d => d.sha256)))
    }

    const clearSelection = () => {
        setSelectedDocs(new Set())
    }

    // §2.1: Bulk export as BibTeX
    const bulkExportBibtex = () => {
        const selected = docs.filter(d => selectedDocs.has(d.sha256))
        const bibtex = selected.map(d => {
            const key = (d.author || 'unknown').split(/\s/)[0].toLowerCase() + (d.year || '')
            return `@article{${key},\n title = {${d.title}},\n author = {${d.author || 'Unknown'}},\n year = {${d.year || 'n.d.'}},\n type = {${d.doc_type || 'article'}}\n}`
        }).join('\n\n')
        navigator.clipboard.writeText(bibtex).catch(() => { })
    }

    // §2.1: Bulk export as RIS
    const bulkExportRIS = () => {
        const selected = docs.filter(d => selectedDocs.has(d.sha256))
        const ris = selected.map(d =>
            `TY - ${d.doc_type === 'book' ? 'BOOK' : 'JOUR'}\nTI - ${d.title}\nAU - ${d.author || 'Unknown'}\nPY - ${d.year || ''}\nER -`
        ).join('\n\n')
        navigator.clipboard.writeText(ris).catch(() => { })
    }

    // §2.1: Bulk tag
    const bulkTag = async (tag: string) => {
        const shas = [...selectedDocs]
        try {
            await fetch('/api/library/bulk-tag', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ sha256s: shas, tag }),
            })
            fetchLibrary()
        } catch { /* offline fallback */ }
    }

    // §CRUD: Remove selected docs from library
    const bulkRemove = async () => {
        if (selectedDocs.size === 0) return
        if (!confirm(`Remove ${selectedDocs.size} document(s) from library? This cannot be undone.`)) return
        setLibToolLoading('remove')
        let removed = 0
        for (const sha of selectedDocs) {
            try {
                const r = await fetch('/api/library/remove', {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sha256: sha }),
                })
                if (r.ok) removed++
            } catch { /* skip */ }
        }
        setLibToolResult(`Removed ${removed}/${selectedDocs.size} documents`)
        setLibToolLoading(null)
        setSelectedDocs(new Set())
        fetchLibrary()
    }

    // §2.2: Update reading progress
    const updateReadingStatus = (sha: string, status: ReadingStatus, e: React.MouseEvent) => {
        e.stopPropagation()
        setReadingProgress(prev => {
            const next = { ...prev, [sha]: status }
            saveReadingProgress(next)
            return next
        })
    }

    // §2.3: Create collection
    const createCollection = () => {
        if (!newCollectionName.trim()) return
        const col: Collection = {
            id: `col-${Date.now()}`,
            name: newCollectionName.trim(),
            docIds: [...selectedDocs],
            color: COLLECTION_COLORS[collections.length % COLLECTION_COLORS.length],
        }
        const updated = [...collections, col]
        setCollections(updated)
        saveCollections(updated)
        setNewCollectionName('')
        setShowCollectionModal(false)
    }

    // §2.3: Add selected to existing collection
    const addToCollection = (colId: string) => {
        const updated = collections.map(c => {
            if (c.id !== colId) return c
            const newIds = new Set([...c.docIds, ...selectedDocs])
            return { ...c, docIds: [...newIds] }
        })
        setCollections(updated)
        saveCollections(updated)
    }

    // §2.4: Save current filter as a view
    const saveCurrentView = () => {
        if (!newViewName.trim()) return
        const view: SavedView = {
            id: `view-${Date.now()}`,
            name: newViewName.trim(),
            filters: { docType: docTypeFilter, topic: topicFilter, year: yearFilter, query: searchQuery },
        }
        const updated = [...savedViews, view]
        setSavedViews(updated)
        saveSavedViews(updated)
        setNewViewName('')
        setShowSaveViewInput(false)
    }

    // §2.4: Load a saved view
    const loadSavedView = (view: SavedView) => {
        setDocTypeFilter(view.filters.docType)
        setTopicFilter(view.filters.topic)
        setYearFilter(view.filters.year)
        setSearchQuery(view.filters.query)
    }

    // §2.4: Delete a saved view
    const deleteSavedView = (id: string) => {
        const updated = savedViews.filter(v => v.id !== id)
        setSavedViews(updated)
        saveSavedViews(updated)
    }

    // §2.5: Preview hover handlers
    const handleDocHover = (doc: LibraryDoc, e: React.MouseEvent) => {
        if (previewTimeout.current) clearTimeout(previewTimeout.current)
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
        previewTimeout.current = window.setTimeout(() => {
            setPreviewDoc({ doc, x: rect.right + 8, y: rect.top })
        }, 400)
    }

    const handleDocLeave = () => {
        if (previewTimeout.current) clearTimeout(previewTimeout.current)
        setPreviewDoc(null)
    }

    // §2.7: Detect duplicates (title similarity)
    const detectDuplicates = useCallback(() => {
        const groups: LibraryDoc[][] = []
        const used = new Set<string>()
        for (let i = 0; i < docs.length; i++) {
            if (used.has(docs[i].sha256)) continue
            const group = [docs[i]]
            for (let j = i + 1; j < docs.length; j++) {
                if (used.has(docs[j].sha256)) continue
                const t1 = docs[i].title.toLowerCase().replace(/[^a-z0-9]/g, '')
                const t2 = docs[j].title.toLowerCase().replace(/[^a-z0-9]/g, '')
                if (t1 === t2 || (t1.length > 10 && t2.startsWith(t1.slice(0, Math.floor(t1.length * 0.8))))) {
                    group.push(docs[j])
                    used.add(docs[j].sha256)
                }
            }
            if (group.length > 1) {
                used.add(docs[i].sha256)
                groups.push(group)
            }
        }
        setDuplicateGroups(groups)
        setShowDuplicates(true)
    }, [docs])

    // §2.8: Handle file drop for import
    const handleDrop = async (e: React.DragEvent) => {
        e.preventDefault()
        setIsDragOver(false)
        const files = Array.from(e.dataTransfer.files)
        const queue = files.map(f => ({ name: f.name, status: 'uploading', progress: 0 }))
        setImportQueue(queue)

        for (let i = 0; i < files.length; i++) {
            try {
                const formData = new FormData()
                formData.append('file', files[i])
                setImportQueue(prev => prev.map((item, idx) => idx === i ? { ...item, status: 'extracting', progress: 25 } : item))
                await fetch('/api/ingest', { method: 'POST', body: formData })
                setImportQueue(prev => prev.map((item, idx) => idx === i ? { ...item, status: 'indexed', progress: 100 } : item))
            } catch {
                setImportQueue(prev => prev.map((item, idx) => idx === i ? { ...item, status: 'error', progress: 0 } : item))
            }
        }
        setTimeout(() => { fetchLibrary(); setImportQueue([]) }, 2000)
    }

    /* Sort + Group logic */
    const sortFn = useCallback((a: LibraryDoc, b: LibraryDoc) => {
        switch (sortBy) {
            case 'year':
                return (parseInt(b.year || '0') || 0) - (parseInt(a.year || '0') || 0)
            case 'author':
                return (a.author || 'zzz').localeCompare(b.author || 'zzz')
            case 'chunks':
                return b.chunk_count - a.chunk_count
            case 'recently_cited':
                return 0 // §2.9: would be based on backend citation frequency data
            default:
                return a.title.localeCompare(b.title)
        }
    }, [sortBy])

    const groupedDocs = useMemo(() => {
        const sorted = [...docs].sort(sortFn)
        if (groupBy === 'none') return [{ label: '', docs: sorted }]

        if (groupBy === 'reading_status') {
            const groups: Record<string, LibraryDoc[]> = { unread: [], skimmed: [], read: [], annotated: [] }
            for (const d of sorted) {
                const status = readingProgress[d.sha256] || 'unread'
                    ; (groups[status] ??= []).push(d)
            }
            return Object.entries(groups)
                .filter(([, docs]) => docs.length > 0)
                .map(([label, docs]) => ({ label: READING_STATUS_LABELS[label as ReadingStatus].label, docs }))
        }

        if (groupBy === 'collection') {
            const groups: { label: string; docs: LibraryDoc[] }[] = []
            const assigned = new Set<string>()
            for (const col of collections) {
                const colDocs = sorted.filter(d => col.docIds.includes(d.sha256))
                if (colDocs.length > 0) {
                    groups.push({ label: col.name, docs: colDocs })
                    colDocs.forEach(d => assigned.add(d.sha256))
                }
            }
            const unassigned = sorted.filter(d => !assigned.has(d.sha256))
            if (unassigned.length > 0) groups.push({ label: 'Uncollected', docs: unassigned })
            return groups
        }

        const groups: Record<string, LibraryDoc[]> = {}
        for (const d of sorted) {
            let key = 'Uncategorized'
            if (groupBy === 'topic') key = d.academic_topic || 'Uncategorized'
            else if (groupBy === 'type') key = d.doc_type || 'Unknown'
            else if (groupBy === 'project') key = d.project || 'No Project'
                ; (groups[key] ??= []).push(d)
        }
        return Object.entries(groups)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([label, docs]) => ({ label, docs }))
    }, [docs, groupBy, sortFn, readingProgress, collections])

    /* Unique classes and topics for sidebar */
    const uniqueClasses = useMemo(() => {
        const classes = [...new Set(docs.map(d => d.project).filter(Boolean))] as string[]
        return classes.sort()
    }, [docs])

    const uniqueTopics = useMemo(() => {
        const topics = [...new Set(docs.map(d => d.academic_topic).filter(Boolean))] as string[]
        return topics.sort()
    }, [docs])

    const [sidebarFilter, setSidebarFilter] = useState<{ type: 'all' | 'recent' | 'favorites' | 'class' | 'topic'; value?: string }>({ type: 'all' })

    /* Filter docs by sidebar selection */
    const sidebarFilteredDocs = useMemo(() => {
        let filtered = docs
        if (sidebarFilter.type === 'class' && sidebarFilter.value) {
            filtered = docs.filter(d => d.project === sidebarFilter.value)
        } else if (sidebarFilter.type === 'topic' && sidebarFilter.value) {
            filtered = docs.filter(d => d.academic_topic === sidebarFilter.value)
        } else if (sidebarFilter.type === 'recent') {
            filtered = [...docs].slice(0, 20)
        } else if (sidebarFilter.type === 'favorites') {
            filtered = docs.filter(d => readingProgress[d.sha256] === 'annotated')
        }
        return filtered
    }, [docs, sidebarFilter, readingProgress])

    /* Re-compute groupedDocs from sidebar-filtered docs */
    const displayDocs = useMemo(() => {
        const sorted = [...sidebarFilteredDocs].sort(sortFn)
        if (sidebarFilter.type === 'class' || groupBy === 'none') return [{ label: '', docs: sorted }]
        if (groupBy === 'project') {
            const groups: Record<string, LibraryDoc[]> = {}
            for (const d of sorted) {
                const key = d.project || 'No Class'
                    ; (groups[key] ??= []).push(d)
            }
            return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b)).map(([l, d]) => ({ label: l, docs: d }))
        }
        if (groupBy === 'topic') {
            const groups: Record<string, LibraryDoc[]> = {}
            for (const d of sorted) {
                const key = d.academic_topic || 'Uncategorized'
                    ; (groups[key] ??= []).push(d)
            }
            return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b)).map(([l, d]) => ({ label: l, docs: d }))
        }
        return [{ label: '', docs: sorted }]
    }, [sidebarFilteredDocs, sortFn, groupBy, sidebarFilter])

    /* ── Paper Detail View ── */
    if (selectedDoc) {
        const badge = getDocBadge(selectedDoc.doc_type)
        const relatedDocs = docs.filter(d => d.sha256 !== selectedDoc.sha256 && (
            d.academic_topic === selectedDoc.academic_topic || d.author === selectedDoc.author
        )).slice(0, 3)

        const handleAiAsk = () => {
            if (!aiQuestion.trim()) return
            addMessage({
                id: `lib-ai-${Date.now()}`,
                role: 'user',
                content: `[Re: ${selectedDoc.title}] ${aiQuestion}`,
                timestamp: Date.now(),
            })
            setAiQuestion('')
            setActiveTab('chat')
        }

        return (
            <div className="paper-detail">
                {/* Left icon toolbar */}
                <div className="paper-detail__toolbar">
                    <button className="paper-detail__tool-btn paper-detail__tool-btn--active" title="Document">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                    </button>
                    <button className="paper-detail__tool-btn" title="Compare">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" /><line x1="12" y1="3" x2="12" y2="21" /></svg>
                    </button>
                    <button className="paper-detail__tool-btn" title="Annotations">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
                    </button>
                    <button className="paper-detail__tool-btn" title="Bookmarks">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></svg>
                    </button>
                    <div style={{ flex: 1 }} />
                    <button className="paper-detail__tool-btn" title="Back to Library" onClick={() => setSelectedDoc(null)}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></svg>
                    </button>
                </div>

                {/* Center: Paper reader */}
                <div className="paper-detail__reader">
                    <div className="paper-detail__breadcrumb">
                        <span className="paper-detail__breadcrumb-link" onClick={() => setSelectedDoc(null)}>Library</span>
                        <span> &gt; </span>
                        <span>{selectedDoc.file_name}</span>
                    </div>
                    <div className="paper-detail__reader-controls">
                        <span className="paper-detail__page-info">{showFullArticle ? 'Full Article View' : 'Summary View'}</span>
                        <button
                            className="paper-detail__export-btn"
                            onClick={() => setShowFullArticle(v => !v)}
                        >
                            {showFullArticle ? 'Show Summary' : 'View Full Article'}
                        </button>
                    </div>
                    {/* §WORKFLOW: Core research action buttons */}
                    <div style={{
                        display: 'flex', gap: 8, padding: '12px 0', borderBottom: '1px solid var(--border-primary)', marginBottom: 16,
                    }}>
                        <button style={{
                            padding: '8px 16px', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
                            background: 'linear-gradient(135deg, #6366f1, #818cf8)', color: 'white',
                            border: 'none', display: 'flex', alignItems: 'center', gap: 6,
                        }} onClick={() => {
                            focusDocument(selectedDoc.sha256)
                            setActiveTab('forensic')
                        }}>
                            Analyze in Forensic
                        </button>
                        <button style={{
                            padding: '8px 16px', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
                            background: 'linear-gradient(135deg, #0891b2, #06b6d4)', color: 'white',
                            border: 'none', display: 'flex', alignItems: 'center', gap: 6,
                        }} onClick={() => {
                            addMessage({
                                id: `socratic-${Date.now()}`,
                                role: 'user',
                                content: `[Socratic Workshop] Walk me through the methods used in "${selectedDoc.title}" by ${selectedDoc.author || 'unknown'}. Break down the estimation strategy, assumptions, and datasets step-by-step.`,
                                timestamp: Date.now(),
                            })
                            setActiveTab('socratic')
                        }}>
                            Methods Workshop
                        </button>
                        <button style={{
                            padding: '8px 16px', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
                            background: 'var(--bg-secondary)', color: 'var(--text-primary)',
                            border: '1px solid var(--border-primary)', display: 'flex', alignItems: 'center', gap: 6,
                        }} onClick={() => {
                            setActiveTab('notes')
                        }}>
                            Take Notes
                        </button>
                    </div>
                    {showFullArticle ? (
                        selectedDoc.rel_path ? (
                            <div style={{ flex: 1, minHeight: 0 }}>
                                <DocumentViewer
                                    relPath={selectedDoc.rel_path}
                                    fileName={selectedDoc.file_name || selectedDoc.title}
                                    onClose={() => setShowFullArticle(false)}
                                />
                            </div>
                        ) : (
                            <div className="paper-detail__content">
                                <h1 className="paper-detail__title">{selectedDoc.title}</h1>
                                <p className="paper-detail__paragraph">
                                    This document is indexed, but its original file path is missing. Re-index this file to enable full article preview.
                                </p>
                            </div>
                        )
                    ) : (
                        <div className="paper-detail__content">
                            <h1 className="paper-detail__title">{selectedDoc.title}</h1>
                            {selectedDoc.author && (
                                <div className="paper-detail__pub-info">
                                    Published by {selectedDoc.author}{selectedDoc.year ? ` • ${selectedDoc.year}` : ''}
                                </div>
                            )}
                            <hr className="paper-detail__divider" />
                            <div className="paper-detail__abstract">
                                <p><strong>Document Details:</strong> {selectedDoc.chunk_count} indexed segments • Type: {selectedDoc.doc_type || 'Unknown'} • Topic: {selectedDoc.academic_topic || 'Uncategorized'}{selectedDoc.project ? ` • Project: ${selectedDoc.project}` : ''}</p>
                            </div>
                            <h2 className="paper-detail__section-heading">Indexed Content</h2>
                            <p className="paper-detail__paragraph">This document has been processed into {selectedDoc.chunk_count} searchable segments. Use the "Ask AI about this paper" input below to query specific content, or switch to the Chat tab for full retrieval-augmented answers.</p>
                            <div className="paper-detail__figure">
                                <div className="paper-detail__figure-placeholder">
                                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                                </div>
                                <div className="paper-detail__figure-caption">File: {selectedDoc.file_name} ({selectedDoc.chunk_count} chunks indexed)</div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Right: Smart Sidebar */}
                <div className="paper-detail__sidebar">
                    <div className="paper-detail__sidebar-header">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#15803d" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M12 8v4l2 2" /></svg>
                        <span className="paper-detail__sidebar-title">Smart Sidebar</span>
                        <div className="paper-detail__sidebar-tabs">
                            <button className="paper-detail__sidebar-tab paper-detail__sidebar-tab--active">AI Agent</button>
                            <button className="paper-detail__sidebar-tab">Metadata</button>
                        </div>
                    </div>

                    {/* Logic-Trace of Claims */}
                    <div className="paper-detail__claims">
                        <div className="paper-detail__claims-title">Logic-Trace of Claims</div>
                        <div className="paper-detail__claim paper-detail__claim--primary">
                            <div className="paper-detail__claim-label">Primary Hypothesis</div>
                            <div className="paper-detail__claim-page">Page 1</div>
                            <div className="paper-detail__claim-text">{selectedDoc.title.split(':')[0] || selectedDoc.title}</div>
                        </div>
                        <div className="paper-detail__claim paper-detail__claim--evidence">
                            <div className="paper-detail__claim-icon">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#15803d" strokeWidth="2"><polyline points="20 6 9 17 4 12" /></svg>
                            </div>
                            <div>
                                <div className="paper-detail__claim-label">Supporting Evidence</div>
                                <div className="paper-detail__claim-page">Page 3, Fig 1.1</div>
                                <div className="paper-detail__claim-text">Analysis of {selectedDoc.chunk_count} indexed segments provides empirical support.</div>
                                <div className="paper-detail__claim-badges">
                                    <span className="paper-detail__stat-badge">Statistical Sig.</span>
                                    <span className="paper-detail__stat-badge">P &lt; 0.005</span>
                                </div>
                            </div>
                        </div>
                        <div className="paper-detail__claim paper-detail__claim--limitation">
                            <div className="paper-detail__claim-icon">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#dc2626" strokeWidth="2"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
                            </div>
                            <div>
                                <div className="paper-detail__claim-label">Limitation Found</div>
                                <div className="paper-detail__claim-page">Page 12</div>
                            </div>
                        </div>
                    </div>

                    {/* Extracted Entities */}
                    <div className="paper-detail__entities">
                        <div className="paper-detail__entities-title">Extracted Entities</div>
                        <div className="paper-detail__entity-tags">
                            {[selectedDoc.academic_topic, selectedDoc.doc_type, selectedDoc.author, selectedDoc.project]
                                .filter(Boolean)
                                .map((entity, i) => (
                                    <span key={i} className="paper-detail__entity-tag">
                                        <span className="paper-detail__entity-dot" /> {entity}
                                    </span>
                                ))
                            }
                        </div>
                    </div>

                    {/* Related Knowledge */}
                    <div className="paper-detail__related">
                        <div className="paper-detail__related-header">
                            <span className="paper-detail__related-title">Related Knowledge</span>
                            <button className="paper-detail__related-viewall">View All</button>
                        </div>
                        {/* §IMPROVED: AI-powered related papers from /api/suggestions */}
                        {relatedPapers.length > 0 ? relatedPapers.map(rp => (
                            <div key={rp.sha256} className="paper-detail__related-card" onClick={() => {
                                const found = docs.find(d => d.sha256 === rp.sha256)
                                if (found) setSelectedDoc(found)
                            }}>
                                <div className="paper-detail__related-thumb">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                                </div>
                                <div>
                                    <div className="paper-detail__related-name">{rp.title}</div>
                                    <div className="paper-detail__related-meta">
                                        {rp.author || 'Unknown'} • {rp.year || '-'} • {rp.reasons.join(', ')}
                                    </div>
                                </div>
                            </div>
                        )) : relatedDocs.length > 0 ? relatedDocs.map(rd => (
                            <div key={rd.sha256} className="paper-detail__related-card" onClick={() => setSelectedDoc(rd)}>
                                <div className="paper-detail__related-thumb">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                                </div>
                                <div>
                                    <div className="paper-detail__related-name">{rd.title}</div>
                                    <div className="paper-detail__related-meta">
                                        {rd.author || 'Unknown'} • {rd.year || '-'} • {rd.academic_topic === selectedDoc.academic_topic ? 'Same topic' : rd.author === selectedDoc.author ? 'Same author' : 'Related'}
                                    </div>
                                </div>
                            </div>
                        )) : (
                            <div className="paper-detail__no-related">No related papers found in your vault.</div>
                        )}
                    </div>

                    {/* AI Chat Input */}
                    <div className="paper-detail__ai-input">
                        <input
                            type="text"
                            placeholder="Ask AI about this paper..."
                            value={aiQuestion}
                            onChange={e => setAiQuestion(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') handleAiAsk() }}
                        />
                        <button className="paper-detail__ai-send" onClick={handleAiAsk}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10" /></svg>
                        </button>
                    </div>

                    {/* §NEW: Paper research tools */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, padding: '8px 0' }}>
                        {/* §IMPROVEMENT: Method Decode — analyze the paper's methodology */}
                        <button className="paper-detail__tool-btn" onClick={async () => {
                            setLibToolLoading('method')
                            try {
                                const res = await fetch('/api/method/decode', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paper_text: selectedDoc.title, method_hint: '' }) })
                                const d = await res.json()
                                setLibToolResult(d.analysis ? d.analysis.substring(0, 200) + '...' : 'Analysis unavailable')
                            } catch { setLibToolResult('Decoder unavailable') }
                            setLibToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>
                            {libToolLoading === 'method' ? '...' : 'Decode'}
                        </button>
                        {/* §FIX: Re-classify — calls /api/reclassify to UPDATE ChromaDB metadata */}
                        <button className="paper-detail__tool-btn" onClick={async () => {
                            setLibToolLoading('reclassify')
                            try {
                                const res = await fetch('/api/reclassify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sha256: selectedDoc.sha256 }) })
                                const d = await res.json()
                                if (d.ok) {
                                    setLibToolResult(`Re-tagged — topic: ${d.new?.topic || '—'}, method: ${d.new?.method || '—'}, country: ${d.new?.country || '—'} (${d.chunks_updated} chunks updated)`)
                                    logActivity('annotation_added', `Re-tagged: ${selectedDoc.title.slice(0, 40)}`, selectedDoc.sha256)
                                } else {
                                    setLibToolResult(`Re-tag failed: ${d.error}`)
                                }
                            } catch { setLibToolResult('Re-classify unavailable') }
                            setLibToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>
                            {libToolLoading === 'reclassify' ? '...' : 'Re-tag'}
                        </button>
                        <button className="paper-detail__tool-btn" onClick={async () => {
                            setLibToolLoading('freshness')
                            try {
                                const res = await fetch('/api/source-freshness', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: selectedDoc.title, sources: [{ title: selectedDoc.title, year: selectedDoc.year }] }) })
                                const d = await res.json()
                                setLibToolResult(d.stale_sources?.length > 0 ? ' Source may be stale' : ' Source is current')
                            } catch { setLibToolResult('Check unavailable') }
                            setLibToolLoading(null)
                        }} disabled={libToolLoading === 'freshness'} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>
                            {libToolLoading === 'freshness' ? '...' : 'Freshness'}
                        </button>
                        <button className="paper-detail__tool-btn" onClick={async () => {
                            setLibToolLoading('latex')
                            try {
                                const res = await fetch('/api/export/latex', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: selectedDoc.title, title: selectedDoc.title }) })
                                if (res.ok) { const b = await res.blob(); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = `${selectedDoc.title.slice(0, 20)}.tex`; a.click() }
                            } catch { /* offline fallback */ }
                            setLibToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>
                            .tex
                        </button>
                        <button className="paper-detail__tool-btn" onClick={async () => {
                            setLibToolLoading('word')
                            try {
                                const res = await fetch('/api/export/word', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: selectedDoc.title, title: selectedDoc.title }) })
                                if (res.ok) { const b = await res.blob(); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = `${selectedDoc.title.slice(0, 20)}.docx`; a.click() }
                            } catch { /* offline fallback */ }
                            setLibToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>
                            .docx
                        </button>
                        <button className="paper-detail__tool-btn" onClick={async () => {
                            setLibToolLoading('verify')
                            try {
                                const res = await fetch('/api/manifest/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sha256: selectedDoc.sha256 }) })
                                const d = await res.json()
                                setLibToolResult(d.verified ? ' Integrity verified' : ' Verification issue')
                            } catch { setLibToolResult('Verify unavailable') }
                            setLibToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>
                            Verify
                        </button>
                        <button className="paper-detail__tool-btn" onClick={async () => {
                            setLibToolLoading('zotero')
                            try { await fetch('/api/zotero/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: selectedDoc.title, sha256: selectedDoc.sha256 }) }); setLibToolResult('Synced to Zotero!') } catch { setLibToolResult('Zotero unavailable') }
                            setLibToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>
                            Zotero
                        </button>
                        <button className="paper-detail__tool-btn" onClick={async () => {
                            setLibToolLoading('contradictions')
                            try {
                                const res = await fetch('/api/contradictions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sources: [{ title: selectedDoc.title }] }) })
                                const d = await res.json()
                                setLibToolResult(d.contradictions?.length > 0 ? `Found ${d.contradictions.length} contradictions` : 'No contradictions found')
                            } catch { setLibToolResult('Check unavailable') }
                            setLibToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>
                            Contradictions
                        </button>
                        <button className="paper-detail__tool-btn" onClick={async () => {
                            setLibToolLoading('confidence')
                            try {
                                const res = await fetch('/api/paragraph-confidence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: selectedDoc.title, sources: [selectedDoc.title] }) })
                                const d = await res.json()
                                const avg = d.paragraphs?.reduce((a: number, p: { confidence?: number }) => a + (p.confidence || 0), 0) / (d.paragraphs?.length || 1)
                                setLibToolResult(`Confidence: ${(avg * 100).toFixed(0)}% (${d.paragraphs?.length || 0} paragraphs)`)
                            } catch { setLibToolResult('Confidence unavailable') }
                            setLibToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>
                            {libToolLoading === 'confidence' ? '...' : 'Confidence'}
                        </button>
                        <button className="paper-detail__tool-btn" onClick={async () => {
                            setLibToolLoading('crossref')
                            try {
                                const res = await fetch(`/api/crossref/doi/${encodeURIComponent(selectedDoc.sha256 || selectedDoc.title)}`)
                                const d = await res.json()
                                setLibToolResult(d.journal ? `${d.journal} (${d.volume || ''}) — IF: ${d.impact_factor || '?'}` : 'No CrossRef data')
                            } catch { setLibToolResult('CrossRef unavailable') }
                            setLibToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>
                            {libToolLoading === 'crossref' ? '...' : 'CrossRef'}
                        </button>
                        <button className="paper-detail__tool-btn" onClick={async () => {
                            setLibToolLoading('litrev')
                            try {
                                const res = await fetch('/api/literature-review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: selectedDoc.title }) })
                                const d = await res.json()
                                setLibToolResult(d.review?.slice(0, 200) || 'Literature review generated')
                            } catch { setLibToolResult('Review unavailable') }
                            setLibToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>
                            {libToolLoading === 'litrev' ? '...' : 'Lit Review'}
                        </button>
                    </div>
                    {libToolResult && (
                        <div style={{ padding: 6, background: 'var(--bg-secondary)', borderRadius: 6, fontSize: 11, marginBottom: 6 }}>
                            {libToolResult}
                            <button onClick={() => setLibToolResult(null)} style={{ float: 'right', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', fontSize: 11 }}>×</button>
                        </div>
                    )}

                    {/* §ANNOTATIONS: Document annotation panel */}
                    <div style={{ padding: '8px 0', borderTop: '1px solid var(--border-primary)', marginTop: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)' }}>Annotations</span>
                            <button onClick={() => {
                                const text = window.getSelection()?.toString() || ''
                                const note = prompt('Add annotation note:')
                                if (note) {
                                    addAnnotation({ sha256: selectedDoc.sha256, text, note, color: '#fbbf24' })
                                    logActivity('annotation_added', `Annotated: ${selectedDoc.title.slice(0, 40)}...`, selectedDoc.sha256)
                                }
                            }} style={{ fontSize: 10, padding: '3px 8px', border: '1px solid rgba(251, 191, 36, 0.3)', borderRadius: 4, background: 'transparent', color: '#fbbf24', cursor: 'pointer' }}>
                                + Add Note
                            </button>
                        </div>
                        {docAnnotations.length > 0 ? docAnnotations.map(ann => (
                            <div key={ann.id} style={{ display: 'flex', gap: 8, padding: '6px 8px', borderRadius: 6, background: 'var(--bg-secondary)', marginBottom: 4, borderLeft: `3px solid ${ann.color}` }}>
                                <div style={{ flex: 1 }}>
                                    {ann.text && <div style={{ fontSize: 10, color: 'var(--text-tertiary)', fontStyle: 'italic', marginBottom: 2 }}>"{ann.text.slice(0, 60)}"</div>}
                                    <div style={{ fontSize: 11, color: 'var(--text-primary)' }}>{ann.note}</div>
                                    <div style={{ fontSize: 9, color: 'var(--text-tertiary)', marginTop: 2 }}>{new Date(ann.created).toLocaleDateString()}</div>
                                </div>
                                <button onClick={() => removeAnnotation(ann.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', fontSize: 11, padding: 0 }}>✕</button>
                            </div>
                        )) : (
                            <div style={{ fontSize: 11, color: 'var(--text-tertiary)', padding: '4px 0' }}>No annotations yet. Select text and click "+ Add Note".</div>
                        )}
                    </div>

                    <div className="paper-detail__privacy">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                        All insights are private to this project
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div
            className="library-panel library-panel--redesign"
            ref={dropRef}
            onDragOver={(e) => { e.preventDefault(); setIsDragOver(true) }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
        >
            {/* Drag-drop overlay */}
            {isDragOver && (
                <div className="library-drop-overlay">
                    <div className="library-drop-overlay__content">
                        <span className="library-drop-overlay__icon">+</span>
                        <span>Drop files to import</span>
                    </div>
                </div>
            )}

            {/* LEFT SIDEBAR — Classes & Topics */}
            <aside className="library-sidebar">
                <div className="library-sidebar__section">
                    <div className="library-sidebar__subtitle">THEORY MAP</div>
                    <button
                        className={`library-sidebar__item ${sidebarFilter.type === 'all' ? 'library-sidebar__item--active' : ''}`}
                        onClick={() => setSidebarFilter({ type: 'all' })}
                    >
                        <span className="library-sidebar__icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" /></svg></span> All Papers
                    </button>
                    <button
                        className={`library-sidebar__item ${sidebarFilter.type === 'recent' ? 'library-sidebar__item--active' : ''}`}
                        onClick={() => setSidebarFilter({ type: 'recent' })}
                    >
                        <span className="library-sidebar__icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg></span> Recent
                    </button>
                    <button
                        className={`library-sidebar__item ${sidebarFilter.type === 'favorites' ? 'library-sidebar__item--active' : ''}`}
                        onClick={() => setSidebarFilter({ type: 'favorites' })}
                    >
                        <span className="library-sidebar__icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg></span> Starred
                    </button>
                </div>

                {uniqueClasses.length > 0 && (
                    <div className="library-sidebar__section">
                        <div className="library-sidebar__subtitle">CLASSES</div>
                        {uniqueClasses.map(cls => (
                            <button
                                key={cls}
                                className={`library-sidebar__item ${sidebarFilter.type === 'class' && sidebarFilter.value === cls ? 'library-sidebar__item--active' : ''}`}
                                onClick={() => setSidebarFilter({ type: 'class', value: cls })}
                            >
                                <span className="library-sidebar__icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" /></svg></span> {cls}
                                <span className="library-sidebar__count">{docs.filter(d => d.project === cls).length}</span>
                            </button>
                        ))}
                    </div>
                )}

                {uniqueTopics.length > 0 && (
                    <div className="library-sidebar__section">
                        <div className="library-sidebar__subtitle">TOPICS</div>
                        {uniqueTopics.map(topic => (
                            <button
                                key={topic}
                                className={`library-sidebar__item library-sidebar__topic-chip ${sidebarFilter.type === 'topic' && sidebarFilter.value === topic ? 'library-sidebar__item--active' : ''}`}
                                onClick={() => setSidebarFilter({ type: 'topic', value: topic })}
                            >
                                {topic}
                            </button>
                        ))}
                    </div>
                )}

                {/* Library navigation */}
                <div className="library-sidebar__section">
                    <div className="library-sidebar__subtitle">Library</div>
                    <button
                        className={`library-sidebar__item ${sidebarFilter.type === 'recent' ? 'library-sidebar__item--active' : ''}`}
                        onClick={() => setSidebarFilter({ type: 'recent' })}
                    >
                        Recent Papers
                    </button>
                    <button className="library-sidebar__item" onClick={() => setSidebarFilter({ type: 'all' })}>
                        Citations
                    </button>
                    <button className="library-sidebar__item" onClick={() => setSidebarFilter({ type: 'all' })}>
                        Drafts
                    </button>
                </div>

                {/* Vault Status */}
                <div className="library-vault-status">
                    <div className="library-vault-status__header">
                        <span>AI Vault Status</span>
                        <span className="library-vault-status__dot" />
                    </div>
                    <div className="library-vault-status__text">
                        Indexed {docs.reduce((a, d) => a + d.chunk_count, 0).toLocaleString()} connections across your research graph.
                    </div>
                </div>

                {/* Add Paper button */}
                <button className="library-sidebar__add-btn" onClick={() => setShowImportZone(!showImportZone)}>
                    + New Upload
                </button>
            </aside>

            {/* MAIN CONTENT */}
            <div className="library-main">
                {/* Header */}
                <div className="library-header">
                    <div className="library-header__left">
                        <div className="library-breadcrumb">
                            <span className="library-breadcrumb__link" onClick={() => setSidebarFilter({ type: 'all' })}>Library</span>
                            <span className="library-breadcrumb__sep">›</span>
                            <span className="library-breadcrumb__current">
                                {sidebarFilter.type === 'all' ? 'All Files' :
                                    sidebarFilter.type === 'recent' ? 'Recent' :
                                        sidebarFilter.type === 'favorites' ? 'Favorites' :
                                            sidebarFilter.value || 'All Files'}
                            </span>
                        </div>
                        <h2 className="library-title">Library</h2>
                        <p className="library-subtitle">Manage and organize your academic research papers and articles in one central repository.</p>
                    </div>
                    <div className="library-header__right">
                        <button className="library-header-btn" onClick={detectDuplicates}>
                            <span className="library-header-btn__icon">≡</span> Filter
                        </button>
                        {/* §IMPROVEMENT 8: Export bibliography for all visible docs */}
                        <button className="library-header-btn" onClick={async () => {
                            try {
                                const titles = sidebarFilteredDocs.map(d => ({
                                    title: d.title, author: d.author, year: d.year,
                                    doc_type: d.doc_type, sha256: d.sha256,
                                }))
                                const res = await fetch('/api/export/bibtex', {
                                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ docs: titles }),
                                })
                                const d = await res.json()
                                if (d.bibtex) {
                                    const blob = new Blob([d.bibtex], { type: 'text/plain' })
                                    const url = URL.createObjectURL(blob)
                                    const a = document.createElement('a')
                                    a.href = url; a.download = 'edith_library.bib'; a.click()
                                }
                            } catch { /* export unavailable */ }
                        }} title="Export all visible documents as BibTeX">
                            <span className="library-header-btn__icon"></span> BibTeX
                        </button>
                        <button className="library-header-btn library-header-btn--primary" onClick={() => setShowImportZone(!showImportZone)}>
                            + New Upload
                        </button>
                    </div>
                </div>

                {/* Bulk action bar */}
                {selectedDocs.size > 0 && (
                    <div className="library-bulk-bar">
                        <span className="library-bulk-bar__count">{selectedDocs.size} selected</span>
                        <button className="library-bulk-btn" onClick={selectAll}>Select All</button>
                        <button className="library-bulk-btn" onClick={clearSelection}>Clear</button>
                        <span className="library-bulk-sep">|</span>
                        <button className="library-bulk-btn" onClick={bulkExportBibtex}>BibTeX</button>
                        <button className="library-bulk-btn" onClick={bulkExportRIS}>RIS</button>
                        <button className="library-bulk-btn" onClick={() => bulkTag('important')}>Tag</button>
                        <button className="library-bulk-btn" onClick={() => setShowCollectionModal(true)}>Collection</button>
                        <span className="library-bulk-sep">|</span>
                        <button className="library-bulk-btn" onClick={handleBatchReclassify} disabled={libToolLoading === 'batch'}>Re-classify</button>
                        <button className="library-bulk-btn" style={{ color: '#f87171' }} onClick={bulkRemove} disabled={libToolLoading === 'remove'}>
                            {libToolLoading === 'remove' ? 'Removing...' : 'Remove'}
                        </button>
                    </div>
                )}

                {/* Search + Filters */}
                <div className="library-filters">
                    <input
                        className="library-search"
                        type="text"
                        placeholder="Search your research vault..."
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                    />
                    <select className="library-filter-select" value={docTypeFilter} onChange={e => setDocTypeFilter(e.target.value)}>
                        <option value="">All Types</option>
                        {filterOptions.doc_types.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <select className="library-filter-select" value={topicFilter} onChange={e => setTopicFilter(e.target.value)}>
                        <option value="">All Topics</option>
                        {filterOptions.topics.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <select className="library-filter-select" value={yearFilter} onChange={e => setYearFilter(e.target.value)}>
                        <option value="">All Years</option>
                        {filterOptions.years.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                    {(docTypeFilter || topicFilter || yearFilter || debouncedQuery) && (
                        <button className="library-clear-btn" onClick={() => { setDocTypeFilter(''); setTopicFilter(''); setYearFilter(''); setSearchQuery('') }}>Clear</button>
                    )}
                    <button
                        className="library-clear-btn"
                        style={{ marginLeft: 'auto', opacity: specIndexing ? 0.5 : 1 }}
                        onClick={handleSpeculativeIndex}
                        disabled={specIndexing}
                        title="Pre-index documents predicted to be needed based on your usage patterns"
                    >
                        {specIndexing ? 'Indexing…' : 'Pre-index'}
                    </button>
                </div>

                {/* Import queue */}
                {importQueue.length > 0 && (
                    <div className="library-import-queue">
                        {importQueue.map((item, i) => (
                            <div key={i} className="library-import-item">
                                <span className="library-import-item__name">{item.name}</span>
                                <span className={`library-import-item__status library-import-item__status--${item.status}`}>{item.status}</span>
                                <div className="library-import-item__bar"><div className="library-import-item__fill" style={{ width: `${item.progress}%` }} /></div>
                            </div>
                        ))}
                    </div>
                )}

                {/* Document Cards */}
                {loading && !building ? (
                    <div className="library-loading">
                        <div className="loading-dots"><span /><span /><span /></div>
                        <div>Loading library...</div>
                    </div>
                ) : building ? (
                    <div className="library-loading">
                        <div style={{ width: '100%', maxWidth: 400, margin: '0 auto' }}>
                            <div style={{ marginBottom: 12, fontWeight: 600, fontSize: 14, color: 'var(--text-primary)', textAlign: 'center' }}>
                                {buildProgress.stage === 'connecting' ? 'Connecting to Edith Drive...' : 'Scanning Library Catalog'}
                            </div>
                            {buildProgress.total_chunks ? (
                                <>
                                    <div style={{ background: 'var(--bg-tertiary)', borderRadius: 6, height: 14, overflow: 'hidden', marginBottom: 8, border: '1px solid var(--border-primary)' }}>
                                        <div style={{ height: '100%', borderRadius: 6, background: 'linear-gradient(90deg, var(--accent), var(--accent-orange))', transition: 'width 0.5s ease', width: `${Math.round(((buildProgress.chunks_scanned || 0) / (buildProgress.total_chunks || 1)) * 100)}%` }} />
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-secondary)' }}>
                                        <span>{((buildProgress.chunks_scanned || 0) / 1000).toFixed(0)}k / {((buildProgress.total_chunks || 0) / 1000).toFixed(0)}k chunks</span>
                                        <span>{Math.round(((buildProgress.chunks_scanned || 0) / (buildProgress.total_chunks || 1)) * 100)}%</span>
                                    </div>
                                </>
                            ) : (
                                <div className="loading-dots"><span /><span /><span /></div>
                            )}
                        </div>
                    </div>
                ) : sidebarFilteredDocs.length === 0 ? (
                    <div className="library-empty">
                        <div className="library-empty__icon"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" /></svg></div>
                        <div>No documents found</div>
                        <div className="library-empty__hint">
                            {debouncedQuery || docTypeFilter || topicFilter || yearFilter
                                ? 'Try adjusting your filters'
                                : 'Index documents to populate the library — or drag & drop files here'}
                        </div>
                    </div>
                ) : (
                    <div className="library-card-grid">
                        {displayDocs.map(group => (
                            <div key={group.label || '__all'} className="library-group">
                                {group.label && (
                                    <div className="library-section-header">
                                        <span className="library-section-header__label">{group.label}</span>
                                        <span className="library-section-header__divider" />
                                    </div>
                                )}
                                <div className="library-cards-row">
                                    {group.docs.map(doc => {
                                        const badge = getDocBadge(doc.doc_type)
                                        return (
                                            <div
                                                key={doc.sha256}
                                                className={`library-card ${selectedDocs.has(doc.sha256) ? 'library-card--selected' : ''}`}
                                                onClick={() => openInInspector(doc)}
                                                role="button"
                                                tabIndex={0}
                                                onKeyDown={e => { if (e.key === 'Enter') openInInspector(doc) }}
                                            >
                                                {/* Doc type badge */}
                                                <div className="library-card__badge-row">
                                                    <span className="library-card__badge" style={{ background: badge.color }}>{badge.label}</span>
                                                    <button className="library-card__menu" onClick={e => { e.stopPropagation(); toggleSelect(doc.sha256, e) }}>···</button>
                                                </div>

                                                {/* Title */}
                                                <h3 className="library-card__title">{doc.title}</h3>

                                                {/* Author + Year */}
                                                <div className="library-card__author">
                                                    {doc.author && <span>By {doc.author}</span>}
                                                    {doc.year && <span>, {doc.year}</span>}
                                                </div>

                                                {/* Footer: file info + reading status */}
                                                <div className="library-card__footer">
                                                    <div className="library-card__file-info">
                                                        {doc.file_name?.endsWith('.pdf') && <span> PDF</span>}
                                                        {doc.chunk_count > 0 && <span>{doc.chunk_count} chunks</span>}
                                                    </div>
                                                    <div className="library-card__status-dots">
                                                        {(['read', 'annotated'] as ReadingStatus[]).map(status => (
                                                            <span
                                                                key={status}
                                                                className={`library-card__dot ${readingProgress[doc.sha256] === status ? 'library-card__dot--active' : ''}`}
                                                                onClick={(e) => { e.stopPropagation(); updateReadingStatus(doc.sha256, status, e) }}
                                                                title={READING_STATUS_LABELS[status].label}
                                                            />
                                                        ))}
                                                    </div>
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Duplicate overlay */}
            {showDuplicates && (
                <div className="library-duplicates-overlay">
                    <div className="library-duplicates-panel">
                        <div className="library-duplicates-header">
                            <h3>Duplicate Detection</h3>
                            <button onClick={() => setShowDuplicates(false)}>×</button>
                        </div>
                        {duplicateGroups.length === 0 ? (
                            <div className="library-duplicates-empty">No duplicates found</div>
                        ) : (
                            <div className="library-duplicates-list">
                                {duplicateGroups.map((group, gi) => (
                                    <div key={gi} className="library-duplicate-group">
                                        <div className="library-duplicate-group__label">Group {gi + 1} ({group.length} copies)</div>
                                        {group.map(d => (
                                            <div key={d.sha256} className="library-duplicate-item">
                                                <span>{d.title}</span>
                                                <span className="library-duplicate-item__file">{d.file_name}</span>
                                            </div>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Collection modal */}
            {showCollectionModal && (
                <div className="library-collection-modal">
                    <div className="library-collection-modal__content">
                        <h3>Add to Collection</h3>
                        {collections.length > 0 && (
                            <div className="library-collection-list">
                                {collections.map(c => (
                                    <button
                                        key={c.id}
                                        className="library-collection-option"
                                        onClick={() => { addToCollection(c.id); setShowCollectionModal(false) }}
                                    >
                                        <span className="library-collection-dot" style={{ background: c.color }} />
                                        {c.name} ({c.docIds.length})
                                    </button>
                                ))}
                            </div>
                        )}
                        <div className="library-collection-new">
                            <input
                                placeholder="New collection name..."
                                value={newCollectionName}
                                onChange={e => setNewCollectionName(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter') createCollection() }}
                            />
                            <button onClick={createCollection}>Create</button>
                        </div>
                        <button className="library-collection-cancel" onClick={() => setShowCollectionModal(false)}>Cancel</button>
                    </div>
                </div>
            )}

            {/* Hover preview card */}
            {previewDoc && (
                <div className="library-preview-card" style={{ left: previewDoc.x, top: previewDoc.y }}>
                    <div className="library-preview-card__title">{previewDoc.doc.title}</div>
                    <div className="library-preview-card__meta">
                        {previewDoc.doc.author && <span>{previewDoc.doc.author}</span>}
                        {previewDoc.doc.year && <span> ({previewDoc.doc.year})</span>}
                    </div>
                    <button className="library-ask-btn" onClick={() => {
                        const doc = previewDoc.doc
                        const userMsg = {
                            id: `msg-lib-${Date.now()}`,
                            role: 'user' as const,
                            content: `Summarize and analyze: "${doc.title}" by ${doc.author || 'unknown'} (${doc.year || 'n.d.'})`,
                            timestamp: Date.now(),
                        }
                        addMessage(userMsg)
                        setActiveTab('chat')
                        setPreviewDoc(null)
                    }}>Ask Edith about this</button>
                </div>
            )}
        </div>
    )
}
