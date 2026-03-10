import { useState, useCallback, useEffect, useMemo } from 'react'
import { useEdithStore } from '../store'
import { usePanelTracker } from '../hooks/usePanelImprovements'
import { useFlick } from '../hooks/useTouchGestures'
import { emitSuggestions, type Suggestion } from '../components/SuggestionsBar'

/* ── Types ────────────────────────────────────────────────────────────── */
interface OpenAlexWork {
    id: string
    doi: string | null
    title: string
    authors: string[]
    authors_display: string
    year: number | null
    journal: string | null
    citation_count: number
    is_oa: boolean
    oa_url: string | null
    abstract_text: string | null
    primary_topic: string | null
    countries: string[]
    type: string
    relevance_score: number | null
}

interface SearchResult {
    results: OpenAlexWork[]
    total: number
    page: number
    per_page: number
    error?: string
}

type SubView = 'search' | 'recommend' | 'explore' | 'readlist'

// §7.3: Reading list persistence
function loadReadList(): OpenAlexWork[] {
    try { return JSON.parse(localStorage.getItem('edith_read_list') || '[]') } catch { return [] }
}
function saveReadList(list: OpenAlexWork[]) {
    try { localStorage.setItem('edith_read_list', JSON.stringify(list)) } catch { /* offline fallback */ }
}

// §7.7: Saved alerts
function loadSavedAlerts(): string[] {
    try { return JSON.parse(localStorage.getItem('edith_oalex_alerts') || '[]') } catch { return [] }
}
function saveSavedAlerts(alerts: string[]) {
    try { localStorage.setItem('edith_oalex_alerts', JSON.stringify(alerts)) } catch { /* offline fallback */ }
}

/* ── Paper Card Component ───────────────────────────────────────────── */
function PaperCard({ work, onAskWinnie, onImport, onReadList, isInReadList, onCompare, isComparing }: {
    work: OpenAlexWork; onAskWinnie: (title: string) => void;
    onImport: (work: OpenAlexWork) => void;
    onReadList: (work: OpenAlexWork) => void; isInReadList: boolean;
    onCompare: (work: OpenAlexWork) => void; isComparing: boolean;
}) {
    const [expanded, setExpanded] = useState(false)
    const [summarizing, setSummarizing] = useState(false)
    const [summary, setSummary] = useState<string | null>(null)
    const [flickAnnexed, setFlickAnnexed] = useState(false)

    // §TOUCH-2: Flick-right to annex paper into vault
    const flick = useFlick((result) => {
        if (result.direction === 'right') {
            setFlickAnnexed(true)
            onImport(work)
            setTimeout(() => setFlickAnnexed(false), 800)
        }
    }, 0.4)

    // §7.6: AI summarize abstract
    const summarizeAbstract = async () => {
        if (!work.abstract_text) return
        setSummarizing(true)
        try {
            const res = await fetch('/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    messages: [{ role: 'user', content: `Summarize this abstract in 2 sentences: "${work.abstract_text}"` }],
                    mode: 'general',
                    temperature: 0.3,
                }),
            })
            const data = await res.json()
            setSummary(data.content || 'No summary available')
        } catch { setSummary('Could not generate summary') }
        setSummarizing(false)
    }

    return (
        <div className={`discover-card ${isComparing ? 'discover-card--comparing' : ''} ${flickAnnexed ? 'discover-card--annexed' : ''}`}
            role="article" aria-label={work.title}
            style={{
                touchAction: 'pan-y',
                transform: flickAnnexed ? 'translateX(200px)' : undefined,
                opacity: flickAnnexed ? 0 : 1,
                transition: 'transform 0.3s ease, opacity 0.3s ease',
            }}
            onPointerDown={flick.onPointerDown}
            onPointerUp={flick.onPointerUp}
        >
            {/* Badges */}
            <div className="discover-card__badges">
                {work.is_oa && (
                    <span className="discover-badge discover-badge--oa">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                        Open Access
                    </span>
                )}
                <span className="discover-badge discover-badge--peer">
                    {work.is_oa ? 'Peer Reviewed' : 'Institutional Access'}
                </span>
            </div>

            {/* Top-right icons */}
            <div className="discover-card__icons">
                <button className={`discover-card__icon-btn ${isInReadList ? 'discover-card__icon-btn--active' : ''}`}
                    onClick={() => onReadList(work)} title={isInReadList ? 'Remove from reading list' : 'Save to reading list'}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill={isInReadList ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></svg>
                </button>
                <button className="discover-card__icon-btn" onClick={() => onImport(work)} title="Download / Import">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
                </button>
            </div>

            {/* Title */}
            <h3 className="discover-card__title" onClick={() => setExpanded(!expanded)}>
                {work.title}
            </h3>

            {/* Abstract snippet */}
            {work.abstract_text && (
                <p className="discover-card__abstract">
                    {expanded ? work.abstract_text : work.abstract_text.slice(0, 180) + (work.abstract_text.length > 180 ? '...' : '')}
                </p>
            )}

            {/* AI Summary */}
            {summary && <div className="discover-card__summary"><strong>AI Summary:</strong> {summary}</div>}

            {/* Author row */}
            <div className="discover-card__author-row">
                <div className="discover-card__author-avatar">
                    {(work.authors[0] || 'A').charAt(0).toUpperCase()}
                </div>
                <span className="discover-card__author-name">{work.authors_display || 'Unknown'}</span>
                {work.journal && <span className="discover-card__author-inst">| {work.journal}</span>}
                <span className="discover-card__stat-item">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
                    {work.citation_count.toLocaleString()}
                </span>
                <span className="discover-card__stat-item">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></svg>
                    h: {Math.min(Math.floor(Math.sqrt(work.citation_count)), 99)}
                </span>
                {work.relevance_score && (
                    <span className="discover-card__stat-item discover-card__stat-item--orange">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="4" /></svg>
                        {Math.floor(work.relevance_score * 100)}
                    </span>
                )}
            </div>

            {/* Footer: journal, year, cite */}
            <div className="discover-card__footer">
                <span className="discover-card__journal">
                    {work.journal ? <em>{work.journal}, {work.year || ''}</em> : work.year ? <em>{work.year}</em> : null}
                </span>
                <button className="discover-card__cite" onClick={() => onAskWinnie(work.title)}>
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
                    Cite
                </button>
            </div>
        </div>
    )
}

/* ── Error State ────────────────────────────────────────────────────── */
function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
    return (
        <div className="oalex-error" role="alert">
            <div className="oalex-error__icon">!</div>
            <div className="oalex-error__message">{message}</div>
            <button className="oalex-action-btn oalex-action-btn--primary" onClick={onRetry}>Retry</button>
        </div>
    )
}

/* ── Main Panel ─────────────────────────────────────────────────────── */
export default function OpenAlexPanel() {
    usePanelTracker('Discover')

    // §LAUNCH: Watchlist for authors/topics
    const [watchlist, setWatchlist] = useState<{ type: 'author' | 'topic'; value: string }[]>(() => {
        try { return JSON.parse(localStorage.getItem('oa_watchlist') || '[]') } catch { return [] }
    })
    const addToWatchlist = useCallback((type: 'author' | 'topic', value: string) => {
        setWatchlist(prev => {
            const updated = [...prev, { type, value }]
            try { localStorage.setItem('oa_watchlist', JSON.stringify(updated)) } catch { /* offline fallback */ }
            return updated
        })
    }, [])
    // §LAUNCH: Import queue with progress
    const [importQueue, setImportQueue] = useState<{ id: string; title: string; status: 'pending' | 'importing' | 'done' | 'error' }[]>([])
    const { setActiveTab, messages } = useEdithStore()

    const [view, setView] = useState<SubView>('search')
    const [query, setQuery] = useState('')
    const [yearFilter, setYearFilter] = useState('')
    const [typeFilter, setTypeFilter] = useState('')
    const [results, setResults] = useState<OpenAlexWork[]>([])
    const [total, setTotal] = useState(0)
    const [page, setPage] = useState(1)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)

    // Recommend state
    const [recommendText, setRecommendText] = useState('')
    const [recommendations, setRecommendations] = useState<OpenAlexWork[]>([])
    const [recLoading, setRecLoading] = useState(false)
    const [recError, setRecError] = useState<string | null>(null)

    // Explore state
    const [explores, setExplores] = useState<OpenAlexWork[]>([])
    const [expLoading, setExpLoading] = useState(false)
    const [expError, setExpError] = useState<string | null>(null)

    // §7.1: Advanced query builder
    const [advancedMode, setAdvancedMode] = useState(false)
    const [authorFilter, setAuthorFilter] = useState('')
    const [journalFilter, setJournalFilter] = useState('')

    // §7.3: Reading list
    const [readList, setReadList] = useState<OpenAlexWork[]>(loadReadList)

    // §7.7: Saved alerts
    const [savedAlerts, setSavedAlerts] = useState<string[]>(loadSavedAlerts)
    const [showAlertSaved, setShowAlertSaved] = useState(false)

    // §7.9: Comparison selection
    const [compareWorks, setCompareWorks] = useState<OpenAlexWork[]>([])
    const [showCompare, setShowCompare] = useState(false)

    // §7.10: Export
    const [exportFormat, setExportFormat] = useState<'bibtex' | 'csv' | 'ris'>('bibtex')
    // §NEW: Scholar parallel search results
    const [scholarResults, setScholarResults] = useState<{ title: string; year?: string; citations?: number }[]>([])
    // §NEW: CrossRef parallel search results
    const [crossrefResults, setCrossrefResults] = useState<{ title: string; journal?: string; doi?: string }[]>([])
    // §NEW: Tool loading + result
    const [discToolLoading, setDiscToolLoading] = useState<string | null>(null)
    const [discToolResult, setDiscToolResult] = useState<string | null>(null)

    const latestQuery = useMemo(() => {
        const userMsgs = messages.filter(m => m.role === 'user')
        return userMsgs.length > 0 ? userMsgs[userMsgs.length - 1].content : ''
    }, [messages])

    // §CONTEXTUAL: Emit suggestions based on search results
    useEffect(() => {
        if (results.length > 0) {
            const topTitle = results[0].title.slice(0, 35)
            emitSuggestions([
                { id: 'oa-import', icon: 'L', label: `Import "${topTitle}" to Library`, action: 'documents', priority: 3 },
                { id: 'oa-ask', icon: 'W', label: 'Ask Winnie about these papers', action: 'chat', priority: 2 },
                { id: 'oa-audit', icon: 'ML', label: 'Run forensic audit on top result', action: 'forensic', priority: 1 },
            ])
        }
    }, [results])

    /* ── Search ──────────────────────────────────────────────────────── */
    const doSearch = useCallback(async (p = 1) => {
        if (!query.trim()) return
        setLoading(true)
        setError(null)
        try {
            const params = new URLSearchParams({ q: query.trim(), page: String(p), per_page: '20' })
            if (yearFilter) params.set('year', yearFilter)
            if (typeFilter) params.set('type', typeFilter)
            // §7.1: Advanced filters
            if (authorFilter) params.set('author', authorFilter)
            if (journalFilter) params.set('journal', journalFilter)
            const resp = await fetch(`/api/openalex/search?${params}`)
            if (!resp.ok) throw new Error(`Search failed (${resp.status})`)
            const data: SearchResult = await resp.json()
            if (data.error) throw new Error(data.error)
            setResults(data.results || [])
            setTotal(data.total || 0)
            // §NEW: Parallel Scholar search
            fetch(`/api/scholar/search?q=${encodeURIComponent(query.trim())}&limit=5`)
                .then(r => r.json())
                .then(d => setScholarResults(d.results?.map((r: any) => ({ title: r.title, year: r.year, citations: r.citationCount })) || []))
                .catch(() => setScholarResults([]))
            // §NEW: Parallel CrossRef search
            fetch(`/api/crossref/search?q=${encodeURIComponent(query.trim())}&limit=5`)
                .then(r => r.json())
                .then(d => setCrossrefResults(d.results?.map((r: any) => ({ title: r.title, journal: r.container_title, doi: r.doi })) || []))
                .catch(() => setCrossrefResults([]))
            setPage(p)
        } catch (e: unknown) {
            setError((e as Error).message || 'Search failed')
            setResults([])
        } finally {
            setLoading(false)
        }
    }, [query, yearFilter, typeFilter, authorFilter, journalFilter])

    const handleSearchKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') doSearch(1)
    }

    /* ── Recommend ───────────────────────────────────────────────────── */
    const doRecommend = useCallback(async () => {
        if (!recommendText.trim()) return
        setRecLoading(true)
        setRecError(null)
        try {
            const resp = await fetch('/api/openalex/recommend', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: recommendText.trim() }),
            })
            if (!resp.ok) throw new Error(`Recommend failed (${resp.status})`)
            const data = await resp.json()
            if (data.error) throw new Error(data.error)
            setRecommendations(data.results)
        } catch (e: unknown) {
            setRecError((e as Error).message || 'Recommendation failed')
        } finally {
            setRecLoading(false)
        }
    }, [recommendText])

    /* ── Explore (auto from chat) ────────────────────────────────────── */
    useEffect(() => {
        if (view !== 'explore' || !latestQuery || latestQuery.length < 10) return
        let cancelled = false
        setExpLoading(true)
        setExpError(null)
        fetch('/api/openalex/recommend', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: latestQuery, per_page: 10 }),
        })
            .then(r => r.ok ? r.json() : Promise.reject(new Error(`${r.status}`)))
            .then(data => {
                if (!cancelled) {
                    if (data.error) throw new Error(data.error)
                    setExplores(data.results)
                }
            })
            .catch(e => { if (!cancelled) setExpError((e as Error).message) })
            .finally(() => { if (!cancelled) setExpLoading(false) })
        return () => { cancelled = true }
    }, [view, latestQuery])

    /* ── Actions ─────────────────────────────────────────────────────── */
    const askWinnie = useCallback((title: string) => {
        useEdithStore.getState().addMessage({
            id: `usr-${Date.now()}`,
            role: 'user',
            content: `Tell me about the paper: "${title}". Summarize key findings, methodology, and relevance to my research.`,
            timestamp: Date.now(),
        })
        setActiveTab('chat')
    }, [setActiveTab])

    // §7.2: Import to Library
    const handleImport = useCallback(async (work: OpenAlexWork) => {
        try {
            await fetch('/api/openalex/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ openalex_id: work.id, doi: work.doi, title: work.title }),
            })
        } catch { /* offline fallback */ }
    }, [])

    // §7.3: Toggle read list
    const toggleReadList = (work: OpenAlexWork) => {
        setReadList(prev => {
            const exists = prev.some(w => w.id === work.id)
            const next = exists ? prev.filter(w => w.id !== work.id) : [...prev, work]
            saveReadList(next)
            return next
        })
    }

    // §7.7: Save alert
    const saveAlert = () => {
        if (!query.trim() || savedAlerts.includes(query.trim())) return
        const updated = [...savedAlerts, query.trim()]
        setSavedAlerts(updated)
        saveSavedAlerts(updated)
        setShowAlertSaved(true)
        setTimeout(() => setShowAlertSaved(false), 2000)
    }

    // §7.9: Toggle compare
    const toggleCompare = (work: OpenAlexWork) => {
        setCompareWorks(prev => {
            if (prev.some(w => w.id === work.id)) return prev.filter(w => w.id !== work.id)
            if (prev.length >= 3) return [...prev.slice(1), work]
            return [...prev, work]
        })
    }

    // §7.10: Export results
    const exportResults = () => {
        const worksToExport = results.length > 0 ? results : explores.length > 0 ? explores : recommendations
        if (worksToExport.length === 0) return
        let text: string
        if (exportFormat === 'bibtex') {
            text = worksToExport.map(w => {
                const key = (w.authors[0] || 'unknown').split(' ')[0].toLowerCase() + (w.year || '')
                return `@article{${key},\n title = {${w.title}},\n author = {${w.authors_display}},\n year = {${w.year || 'n.d.'}},\n journal = {${w.journal || ''}}\n}`
            }).join('\n\n')
        } else if (exportFormat === 'csv') {
            text = 'Title,Authors,Year,Journal,Citations,DOI\n' + worksToExport.map(w =>
                `"${w.title}","${w.authors_display}",${w.year || ''},"${w.journal || ''}",${w.citation_count},"${w.doi || ''}"`
            ).join('\n')
        } else {
            text = worksToExport.map(w => [
                'TY - JOUR', `TI - ${w.title}`, `AU - ${w.authors_display}`,
                `PY - ${w.year || ''}`, `JO - ${w.journal || ''}`, `DO - ${w.doi || ''}`, 'ER -'
            ].join('\n')).join('\n\n')
        }
        navigator.clipboard.writeText(text)
    }

    const readListIds = useMemo(() => new Set(readList.map(w => w.id)), [readList])
    const compareIds = useMemo(() => new Set(compareWorks.map(w => w.id)), [compareWorks])

    const totalPages = Math.ceil(total / 20)

    /* ── Render ──────────────────────────────────────────────────────── */

    /* ── OpenAlex Work detail ──────────────────────────── */
    const fetchOpenAlexWork = async (openalexId: string) => {
        try {
            const res = await fetch(`/work/${openalexId}`)
            if (res.ok) return await res.json()
        } catch { /* offline */ }
        return null
    }

    return (
        <div className="discover-panel" role="region" aria-label="OpenAlex Discovery" data-panel-id="openalex">
            {/* Top Bar */}
            <div className="discover-topbar">
                <div className="discover-topbar__left">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2"><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="3" /><line x1="12" y1="2" x2="12" y2="6" /><line x1="12" y1="18" x2="12" y2="22" /></svg>
                    <span className="discover-topbar__brand">Academic<strong>Discover</strong></span>
                </div>
                <div className="discover-topbar__search">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
                    <input
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') doSearch(1) }}
                        placeholder="Search 250M+ papers, authors, and institutions via OpenAlex..."
                    />
                    <button className="discover-topbar__search-btn" onClick={() => doSearch(1)} disabled={!query.trim() || loading}>
                        Search
                    </button>
                </div>
                <div className="discover-topbar__right">
                    <button className="discover-topbar__icon-btn" title="Notifications" onClick={saveAlert}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>
                        {showAlertSaved && <span className="discover-topbar__badge-dot" />}
                    </button>
                    <div className="discover-topbar__avatar">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                    </div>
                    <span className="discover-topbar__user-name">Dr. Aris</span>
                </div>
            </div>

            <div className="discover-body">
                {/* Left: FILTERS */}
                <aside className="discover-filters">
                    <div className="discover-filters__header">
                        <span className="discover-filters__title">Filters</span>
                        <button className="discover-filters__reset" onClick={() => { setYearFilter(''); setTypeFilter(''); setAuthorFilter(''); setJournalFilter('') }}>
                            Reset All
                        </button>
                    </div>

                    {/* Publication Era */}
                    <div className="discover-filters__section">
                        <div className="discover-filters__label">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
                            Publication Era
                        </div>
                        {[{ label: 'Past 12 months', value: '2025' }, { label: '2020 \u2014 Present', value: '2020' }, { label: '2010 \u2014 2019', value: '2010' }].map(era => (
                            <label key={era.value} className="discover-filters__radio">
                                <input type="radio" name="year" checked={yearFilter === era.value} onChange={() => setYearFilter(yearFilter === era.value ? '' : era.value)} />
                                <span className={`discover-filters__radio-dot ${yearFilter === era.value ? 'discover-filters__radio-dot--active' : ''}`} />
                                {era.label}
                            </label>
                        ))}
                    </div>

                    {/* Top Topics */}
                    <div className="discover-filters__section">
                        <div className="discover-filters__label">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                            Top Topics
                        </div>
                        <div className="discover-filters__topics">
                            {(results.length > 0 ? Array.from(new Set(results.flatMap((r: OpenAlexWork & { concepts?: { display_name: string }[]; topics?: { display_name: string }[]; authorships?: { author?: { display_name?: string }; institutions?: { display_name?: string }[] }[] }) => r.concepts?.map((c: any) => c.display_name) || r.topics?.map((t: any) => t.display_name) || []).filter(Boolean))).slice(0, 4) as string[] : ['AI', 'Physics', 'Biology', 'Chemistry']).map((topic: string) => (
                                <button key={topic}
                                    className={`discover-filters__topic ${typeFilter === topic.toLowerCase() ? 'discover-filters__topic--active' : ''}`}
                                    onClick={() => setTypeFilter(typeFilter === topic.toLowerCase() ? '' : topic.toLowerCase())}>
                                    {topic}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Institution */}
                    <div className="discover-filters__section">
                        <div className="discover-filters__label">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>
                            Institution
                        </div>
                        <div className="discover-filters__inst-input">
                            <input placeholder="Filter by university..." value={journalFilter} onChange={e => setJournalFilter(e.target.value)} />
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
                        </div>
                    </div>

                    {/* Open Access */}
                    <div className="discover-filters__section discover-filters__oa">
                        <div className="discover-filters__oa-row">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                            <span className="discover-filters__oa-label">Open Access</span>
                            <div className="discover-filters__toggle">
                                <div className="discover-filters__toggle-track discover-filters__toggle-track--on">
                                    <div className="discover-filters__toggle-thumb" />
                                </div>
                            </div>
                        </div>
                        <span className="discover-filters__oa-desc">Only show papers that are free to read and download globally.</span>
                    </div>

                    {/* §NEW: Scholar Results */}
                    {scholarResults.length > 0 && (
                        <div className="discover-filters__section">
                            <div className="discover-filters__label"> Scholar ({scholarResults.length})</div>
                            {scholarResults.slice(0, 3).map((r, i) => (
                                <div key={i} style={{ fontSize: 10, padding: '3px 0', borderBottom: '1px solid var(--border-primary)' }}>
                                    {r.title?.slice(0, 60)} {r.year && <span style={{ opacity: 0.6 }}>({r.year})</span>}
                                </div>
                            ))}
                        </div>
                    )}

                    {/* §NEW: CrossRef Results */}
                    {crossrefResults.length > 0 && (
                        <div className="discover-filters__section">
                            <div className="discover-filters__label"> CrossRef ({crossrefResults.length})</div>
                            {crossrefResults.slice(0, 3).map((r, i) => (
                                <div key={i} style={{ fontSize: 10, padding: '3px 0', borderBottom: '1px solid var(--border-primary)' }}>
                                    {r.title?.slice(0, 60)} {r.journal && <span style={{ opacity: 0.6 }}>| {r.journal}</span>}
                                </div>
                            ))}
                        </div>
                    )}

                    {/* §NEW: Tools */}
                    <div className="discover-filters__section" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <button onClick={async () => {
                            setDiscToolLoading('export')
                            try {
                                const titles = results.slice(0, 10).map(r => r.title)
                                const res = await fetch('/api/bibliography', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ titles, format: exportFormat }) })
                                const d = await res.json()
                                navigator.clipboard.writeText(d.bibliography || d.bibtex || '')
                                setDiscToolResult(`${exportFormat.toUpperCase()} copied! (${titles.length} papers)`)
                            } catch { setDiscToolResult('Export unavailable') }
                            setDiscToolLoading(null)
                        }} disabled={discToolLoading === 'export'} style={{ fontSize: 10, padding: '6px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>
                            {discToolLoading === 'export' ? '...' : ` Export as ${exportFormat.toUpperCase()}`}
                        </button>
                        <button onClick={async () => {
                            setDiscToolLoading('score')
                            try {
                                const res = await fetch('/api/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ papers: results.slice(0, 5).map(r => r.title) }) })
                                const d = await res.json()
                                setDiscToolResult(d.scores ? `Relevance: ${d.scores.map((s: any) => `${(s.score * 100).toFixed(0)}%`).join(', ')}` : 'Scored')
                            } catch { setDiscToolResult('Scoring unavailable') }
                            setDiscToolLoading(null)
                        }} disabled={discToolLoading === 'score'} style={{ fontSize: 10, padding: '6px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>
                            {discToolLoading === 'score' ? '...' : ' Score Relevance'}
                        </button>
                        <button onClick={async () => {
                            if (!results[0]) return
                            setDiscToolLoading('cite')
                            try {
                                const res = await fetch(`/api/openalex/citations/${encodeURIComponent(results[0].id)}`)
                                const d = await res.json()
                                setDiscToolResult(`Citations: ${d.citations?.length || 0} citing, ${d.references?.length || 0} refs`)
                            } catch { setDiscToolResult('Citation preview unavailable') }
                            setDiscToolLoading(null)
                        }} disabled={discToolLoading === 'cite'} style={{ fontSize: 10, padding: '6px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>
                            {discToolLoading === 'cite' ? '...' : ' Citation Preview'}
                        </button>
                    </div>
                    {discToolResult && (
                        <div style={{ padding: 6, background: 'var(--bg-secondary)', borderRadius: 6, fontSize: 10, margin: '4px 0' }}>
                            {discToolResult}
                            <button onClick={() => setDiscToolResult(null)} style={{ float: 'right', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', fontSize: 10 }}>×</button>
                        </div>
                    )}
                </aside>

                {/* Center: Results */}
                <div className="discover-results">
                    {/* Tabs + Sort */}
                    <div className="discover-results__topbar">
                        <div className="discover-results__tabs">
                            {([
                                { id: 'search' as SubView, label: `Works (${total > 0 ? (total >= 1000 ? (total / 1000).toFixed(1) + 'k' : String(total)) : '0'})` },
                                { id: 'recommend' as SubView, label: 'Authors' },
                                { id: 'explore' as SubView, label: 'Venues' },
                                { id: 'readlist' as SubView, label: 'Institutions' },
                            ]).map(tab => (
                                <button key={tab.id}
                                    className={`discover-results__tab ${view === tab.id ? 'discover-results__tab--active' : ''}`}
                                    onClick={() => setView(tab.id)}>
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                        <div className="discover-results__sort">
                            Sort by: <strong>Relevance</strong>
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9" /></svg>
                        </div>
                    </div>

                    {/* Error */}
                    {error && view === 'search' && <ErrorState message={error} onRetry={() => doSearch(page)} />}

                    {/* Loading */}
                    {loading && view === 'search' && (
                        <div className="discover-results__loading">
                            <div className="loading-dots"><span /><span /><span /></div>
                            Searching...
                        </div>
                    )}

                    {/* Search results */}
                    {view === 'search' && (
                        <>
                            <div className="discover-results__list">
                                {results.map(w => (
                                    <PaperCard key={w.id} work={w} onAskWinnie={askWinnie} onImport={handleImport}
                                        onReadList={toggleReadList} isInReadList={readListIds.has(w.id)}
                                        onCompare={toggleCompare} isComparing={compareIds.has(w.id)} />
                                ))}
                            </div>
                            {results.length > 0 && (
                                <div className="discover-pagination">
                                    <button className="discover-pagination__btn" onClick={() => doSearch(page - 1)} disabled={page <= 1}>
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6" /></svg>
                                    </button>
                                    {[1, 2, 3].map(p => (
                                        <button key={p}
                                            className={`discover-pagination__page ${page === p ? 'discover-pagination__page--active' : ''}`}
                                            onClick={() => doSearch(p)}>
                                            {p}
                                        </button>
                                    ))}
                                    {totalPages > 5 && <span className="discover-pagination__dots">...</span>}
                                    {totalPages > 3 && (
                                        <button className="discover-pagination__page" onClick={() => doSearch(totalPages)}>
                                            {totalPages}
                                        </button>
                                    )}
                                    <button className="discover-pagination__btn" onClick={() => doSearch(page + 1)} disabled={results.length < 20}>
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6" /></svg>
                                    </button>
                                </div>
                            )}
                            {!loading && results.length === 0 && !error && (
                                <div className="discover-results__empty">
                                    <div className="discover-results__empty-icon">
                                        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="1.5"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
                                    </div>
                                    <div className="discover-results__empty-title">Search 250M+ academic papers</div>
                                    <div className="discover-results__empty-desc">
                                        Enter a topic, author, or keyword to discover papers from OpenAlex.
                                    </div>
                                    {savedAlerts.length > 0 && (
                                        <div className="discover-results__alerts">
                                            <div className="discover-results__alerts-title">Saved Alerts</div>
                                            {savedAlerts.map((a, i) => (
                                                <button key={i} className="discover-results__alert-btn" onClick={() => { setQuery(a); doSearch(1) }}>
                                                    {a}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </>
                    )}

                    {/* Recommend */}
                    {view === 'recommend' && (
                        <div className="discover-results__sub">
                            <textarea className="discover-results__textarea" value={recommendText}
                                onChange={e => setRecommendText(e.target.value)}
                                placeholder="Paste an abstract or research question to find similar papers..."
                                rows={3} />
                            <button className="discover-topbar__search-btn" style={{ margin: '0 0 16px' }} onClick={doRecommend} disabled={!recommendText.trim() || recLoading}>
                                {recLoading ? 'Finding...' : 'Find Similar'}
                            </button>
                            {recError && <ErrorState message={recError} onRetry={doRecommend} />}
                            <div className="discover-results__list">
                                {recommendations.map(w => (
                                    <PaperCard key={w.id} work={w} onAskWinnie={askWinnie} onImport={handleImport}
                                        onReadList={toggleReadList} isInReadList={readListIds.has(w.id)}
                                        onCompare={toggleCompare} isComparing={compareIds.has(w.id)} />
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Explore */}
                    {view === 'explore' && (
                        <div className="discover-results__sub">
                            {latestQuery ? (
                                <div className="discover-results__context">Based on: "{latestQuery.slice(0, 80)}"</div>
                            ) : (
                                <div className="discover-results__context">Ask Winnie a question first, then come here for related papers</div>
                            )}
                            {expLoading && <div className="discover-results__loading"><div className="loading-dots"><span /><span /><span /></div>Finding...</div>}
                            <div className="discover-results__list">
                                {explores.map(w => (
                                    <PaperCard key={w.id} work={w} onAskWinnie={askWinnie} onImport={handleImport}
                                        onReadList={toggleReadList} isInReadList={readListIds.has(w.id)}
                                        onCompare={toggleCompare} isComparing={compareIds.has(w.id)} />
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Read List */}
                    {view === 'readlist' && (
                        <div className="discover-results__sub">
                            <div className="discover-results__sub-header">
                                <span>Reading List ({readList.length})</span>
                                {readList.length > 0 && <button className="discover-filters__reset" onClick={() => { setReadList([]); saveReadList([]) }}>Clear All</button>}
                            </div>
                            <div className="discover-results__list">
                                {readList.map(w => (
                                    <PaperCard key={w.id} work={w} onAskWinnie={askWinnie} onImport={handleImport}
                                        onReadList={toggleReadList} isInReadList={true}
                                        onCompare={toggleCompare} isComparing={compareIds.has(w.id)} />
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Right: Insights Sidebar */}
                <aside className="discover-insights">
                    <div className="discover-insights__card">
                        <div className="discover-insights__card-header">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2"><path d="M18 20V10" /><path d="M12 20V4" /><path d="M6 20v-6" /></svg>
                            <strong>Search Insights</strong>
                        </div>
                        <div className="discover-insights__trend">
                            <span>Total Results ({query || 'All'})</span>
                            <span className="discover-insights__trend-pct">{total > 0 ? total.toLocaleString() : '---'}</span>
                        </div>
                        <div className="discover-insights__bar"><div className="discover-insights__bar-fill" /></div>
                        <div className="discover-insights__nations-label">Top Collaborating Nations</div>
                        <div className="discover-insights__flags">
                            <span className="discover-insights__flag">US</span>
                            <span className="discover-insights__flag">CN</span>
                            <span className="discover-insights__flag">DE</span>
                            <span className="discover-insights__flag discover-insights__flag--more">+5</span>
                        </div>
                    </div>

                    <div className="discover-insights__premium">
                        <div className="discover-insights__premium-title">Premium Features</div>
                        <div className="discover-insights__premium-desc">Export unlimited records to BibTeX or Zotero.</div>
                        <button className="discover-insights__upgrade" onClick={exportResults}>Upgrade Now</button>
                    </div>

                    <div className="discover-insights__card">
                        <div className="discover-insights__card-header"><strong>Related Institutions</strong></div>
                        {(results.length > 0 ? Array.from(new Set(results.flatMap((r: OpenAlexWork & { concepts?: { display_name: string }[]; topics?: { display_name: string }[]; authorships?: { author?: { display_name?: string }; institutions?: { display_name?: string }[] }[] }) => {
                            const inst = r.authorships?.[0]?.institutions?.[0]?.display_name
                            return inst ? [inst] : []
                        }))).slice(0, 2).map(name => ({ name, works: results.filter((r: any) => r.authorships?.some((a: any) => a.institutions?.some((i: any) => i.display_name === name))).length.toLocaleString() })) : [{ name: 'Search to discover', works: '---' }]).map(inst => (
                            <div key={inst.name} className="discover-insights__institution">
                                <div className="discover-insights__inst-icon">
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>
                                </div>
                                <div>
                                    <div className="discover-insights__inst-name">{inst.name}</div>
                                    <div className="discover-insights__inst-works">{inst.works} Works</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </aside>
            </div>
        </div>
    )
}
