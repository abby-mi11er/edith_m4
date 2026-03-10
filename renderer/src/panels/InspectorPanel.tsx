import { useEdithStore, Source, ChatMessage } from '../store'
import { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { DocumentViewer } from './DocumentViewer'
import { usePanelTracker, useExport } from '../hooks/usePanelImprovements'
import { useForceClick } from '../hooks/useGestureEngine'
import { emitSuggestions, type Suggestion } from '../components/SuggestionsBar'

/** Highlight p-values with significance coloring */
function highlightPValues(text: string): React.ReactNode {
    if (!text) return text
    const pvalPattern = /p\s*[<=]\s*(0\.\d+)/gi
    const parts = text.split(pvalPattern)
    if (parts.length === 1) return null // no p-values found
    return (
        <>
            {parts.map((part, i) => {
                if (i % 2 === 1) {
                    const pval = parseFloat(part)
                    const cls = pval < 0.05 ? 'pval-significant'
                        : pval <= 0.10 ? 'pval-marginal'
                            : 'pval-insignificant'
                    return <span key={i} className={cls}>p={part}</span>
                }
                return <span key={i}>{part}</span>
            })}
        </>
    )
}

/** Explain a term via backend pedagogy */
async function explainTerm(term: string): Promise<string> {
    try {
        const res = await fetch('/api/explain-term', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ term }),
        })
        if (res.ok) return (await res.json()).explanation || ''
    } catch { /* offline */ }
    return ''
}

/** Highlight query-related terms in a snippet */
function highlightSnippet(text: string, query?: string): React.ReactNode {
    if (!query || !text) return text
    const words = query.split(/\s+/).filter(w => w.length > 2).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    if (words.length === 0) return text
    const pattern = new RegExp(`(${words.join('|')})`, 'gi')
    const parts = text.split(pattern)
    return (
        <>
            {parts.map((part, i) =>
                pattern.test(part)
                    ? <mark key={i} className="inspector-highlight">{part}</mark>
                    : <span key={i}>{part}</span>
            )}
        </>
    )
}

/** Format APA citation */
function formatAPA(s: Source): string {
    const author = s.author || 'Unknown Author'
    const year = s.year || 'n.d.'
    const title = s.title || 'Untitled'
    return `${author} (${year}). ${title}.`
}

/** Format MLA citation */
function formatMLA(s: Source): string {
    const author = s.author || 'Unknown Author'
    const title = s.title || 'Untitled'
    const year = s.year || 'n.d.'
    return `${author}. "${title}." ${year}.`
}

/** Format Chicago citation */
function formatChicago(s: Source): string {
    const author = s.author || 'Unknown Author'
    const title = s.title || 'Untitled'
    const year = s.year || 'n.d.'
    return `${author}. "${title}." ${year}.`
}

/** §5.6: Format BibTeX */
function formatBibTeX(s: Source): string {
    const key = (s.author || 'unknown').split(/\s/)[0].toLowerCase() + (s.year || '')
    return `@article{${key},\n title = {${s.title || 'Untitled'}},\n author = {${s.author || 'Unknown'}},\n year = {${s.year || 'n.d.'}}\n}`
}

type CitationFormat = 'apa' | 'mla' | 'chicago' | 'bibtex'

// §5.1: Annotation interface
interface Annotation {
    id: string
    sourceId: string
    text: string
    note: string
    color: string
    created: number
}

// §5.1: Persist annotations
function loadAnnotations(): Annotation[] {
    try { return JSON.parse(localStorage.getItem('edith_annotations') || '[]') } catch { return [] }
}
function saveAnnotations(a: Annotation[]) {
    try { localStorage.setItem('edith_annotations', JSON.stringify(a)) } catch { /* offline fallback */ }
}

// §5.5: Co-citation tracking
interface CoCitation {
    sourceA: string
    sourceB: string
    count: number
}

/** Single source detail view */
function SourceDetail({ source, query, onPin, onViewDoc, annotations, onAddAnnotation }: {
    source: Source; query: string; onPin: (s: Source) => void; onViewDoc: (s: Source) => void;
    annotations: Annotation[]; onAddAnnotation: (sourceId: string, text: string, note: string, color: string) => void
}) {
    const [citeFmt, setCiteFmt] = useState<CitationFormat>('apa')
    const [copied, setCopied] = useState<string | null>(null)
    const [showAnnotationForm, setShowAnnotationForm] = useState(false)
    const [annotationNote, setAnnotationNote] = useState('')
    const [annotationColor, setAnnotationColor] = useState('#388bfd')

    // §5.2: Cross-referenced sources
    const [crossRefs, setCrossRefs] = useState<{ title: string; sha256: string; score: number }[]>([])
    const [loadingCrossRefs, setLoadingCrossRefs] = useState(false)

    // §5.5: Co-citations
    const [coCitations, setCoCitations] = useState<{ title: string; sha256: string; co_count: number }[]>([])

    // §5.9: Source version history
    const [showVersions, setShowVersions] = useState(false)

    useEffect(() => {
        if (!source.sha256) return
        // §5.2: Fetch cross-references
        setLoadingCrossRefs(true)
        fetch(`/api/search?q=${encodeURIComponent(source.title || '')}&limit=5&exclude=${source.sha256}`)
            .then(r => r.json())
            .then(data => {
                setCrossRefs((data.results || []).filter((r: { sha256?: string }) => r.sha256 !== source.sha256).slice(0, 4))
            })
            .catch(() => { })
            .finally(() => setLoadingCrossRefs(false))
    }, [source.sha256, source.title])

    const copyText = useCallback((text: string, label: string) => {
        navigator.clipboard.writeText(text)
        setCopied(label)
        setTimeout(() => setCopied(null), 1500)
    }, [])

    const citationText = useMemo(() => {
        switch (citeFmt) {
            case 'apa': return formatAPA(source)
            case 'mla': return formatMLA(source)
            case 'chicago': return formatChicago(source)
            case 'bibtex': return formatBibTeX(source) // §5.6
        }
    }, [source, citeFmt])

    const tierLabel = (t: string | null) => {
        if (!t) return null
        switch (t) {
            case 'A': return 'Tier A'
            case 'B': return 'Tier B'
            case 'C': return 'Tier C'
            default: return t
        }
    }

    const sourceAnnotations = annotations.filter(a => a.sourceId === source.sha256)

    return (
        <div role="region" data-panel-id="inspector" aria-label="Inspector" className="inspector-source-detail">
            {/* Rich Header */}
            <div className="inspector-source-header">
                <div className="inspector-source-title">{source.title || 'Untitled'}</div>
                {(source.author || source.year) && (
                    <div className="inspector-source-meta-line">
                        {source.author && <span>{source.author}</span>}
                        {source.year && <span className="inspector-year">({source.year})</span>}
                    </div>
                )}
                <div className="inspector-badges">
                    {source.doc_type && <span className="inspector-badge inspector-badge--type">{source.doc_type}</span>}
                    {source.academic_topic && <span className="inspector-badge inspector-badge--topic">{source.academic_topic}</span>}
                    {source.tier && <span className="inspector-badge inspector-badge--tier">{tierLabel(source.tier)}</span>}
                </div>
            </div>

            {/* Score bar */}
            <div className="inspector-score-bar">
                <div className="inspector-score-fill" style={{ width: `${Math.min(100, source.score * 100)}%` }} />
                <span className="inspector-score-label">{(source.score * 100).toFixed(0)}% relevance</span>
            </div>

            {/* §5.4: Reading time estimate */}
            <div className="inspector-reading-time">
                ~{Math.max(1, Math.ceil((source.snippet?.length || 0) / 250))} min read
                {source.page && <span> · Page {source.page}</span>}
            </div>

            {/* Quoted snippet with highlights */}
            {source.snippet && (
                <div className="inspector-quote-block">
                    <div className="inspector-quote-label">
                        Quoted Passage
                        {/* §5.1: Add annotation button */}
                        <button className="inspector-annotate-btn" onClick={() => setShowAnnotationForm(!showAnnotationForm)} title="Add annotation">

                        </button>
                    </div>
                    <blockquote className="inspector-quote">
                        {highlightSnippet(source.snippet, query)}
                    </blockquote>
                </div>
            )}

            {/* §5.1: Annotation form */}
            {showAnnotationForm && (
                <div className="inspector-annotation-form">
                    <textarea
                        placeholder="Add your annotation..."
                        value={annotationNote}
                        onChange={e => setAnnotationNote(e.target.value)}
                        rows={2}
                    />
                    <div className="inspector-annotation-form__actions">
                        <div className="inspector-annotation-colors">
                            {['#388bfd', '#f0b429', '#f85149', '#3fb950', '#a371f7'].map(c => (
                                <button key={c} className={`inspector-color-btn ${annotationColor === c ? 'inspector-color-btn--active' : ''}`}
                                    style={{ background: c }} onClick={() => setAnnotationColor(c)} />
                            ))}
                        </div>
                        <button className="inspector-action-btn inspector-action-btn--sm" onClick={() => {
                            if (annotationNote.trim()) {
                                onAddAnnotation(source.sha256, source.snippet?.slice(0, 100) || '', annotationNote, annotationColor)
                                setAnnotationNote('')
                                setShowAnnotationForm(false)
                            }
                        }}>Save</button>
                    </div>
                </div>
            )}

            {/* §5.1: Existing annotations */}
            {sourceAnnotations.length > 0 && (
                <div className="inspector-annotations">
                    <div className="inspector-annotations__title">Annotations ({sourceAnnotations.length})</div>
                    {sourceAnnotations.map(a => (
                        <div key={a.id} className="inspector-annotation" style={{ borderLeftColor: a.color }}>
                            <div className="inspector-annotation__note">{a.note}</div>
                            <div className="inspector-annotation__date">{new Date(a.created).toLocaleDateString()}</div>
                        </div>
                    ))}
                </div>
            )}

            {/* Metadata grid */}
            <div className="inspector-meta-grid">
                {source.section_heading && (
                    <div className="inspector-meta-item">
                        <span className="inspector-meta-key">Section</span>
                        <span className="inspector-meta-val">{source.section_heading}</span>
                    </div>
                )}
                {source.page !== null && source.page !== undefined && (
                    <div className="inspector-meta-item">
                        <span className="inspector-meta-key">Page</span>
                        <span className="inspector-meta-val">{source.page}</span>
                    </div>
                )}
                {source.file_name && (
                    <div className="inspector-meta-item">
                        <span className="inspector-meta-key">File</span>
                        <span className="inspector-meta-val">{source.file_name}</span>
                    </div>
                )}
                {source.vector_score !== null && (
                    <div className="inspector-meta-item">
                        <span className="inspector-meta-key">Vector</span>
                        <span className="inspector-meta-val">{((source.vector_score ?? 0) * 100).toFixed(0)}%</span>
                    </div>
                )}
                {source.bm25_score !== null && (
                    <div className="inspector-meta-item">
                        <span className="inspector-meta-key">BM25</span>
                        <span className="inspector-meta-val">{((source.bm25_score ?? 0) * 100).toFixed(0)}%</span>
                    </div>
                )}
            </div>

            {/* Citation Formatter — §5.6: Added BibTeX */}
            <div className="inspector-cite-block">
                <div className="inspector-cite-header">
                    <span className="inspector-cite-label">Citation</span>
                    <div className="inspector-cite-fmts">
                        {(['apa', 'mla', 'chicago', 'bibtex'] as CitationFormat[]).map(f => (
                            <button key={f} className={`inspector-cite-fmt ${citeFmt === f ? 'inspector-cite-fmt--active' : ''}`}
                                onClick={() => setCiteFmt(f)}>
                                {f.toUpperCase()}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="inspector-cite-text">{citationText}</div>
                <button className="inspector-action-btn inspector-action-btn--sm" onClick={() => copyText(citationText, 'cite')}>
                    {copied === 'cite' ? 'Copied!' : 'Copy Citation'}
                </button>
            </div>

            {/* §5.2: Cross-references */}
            {crossRefs.length > 0 && (
                <div className="inspector-crossrefs">
                    <div className="inspector-crossrefs__title">Related Sources</div>
                    {crossRefs.map((ref, i) => (
                        <button key={i} className="inspector-crossref" onClick={() => {
                            useEdithStore.getState().setSelection({
                                id: ref.sha256, type: 'citation', title: ref.title, content: null,
                                metadata: { sha256: ref.sha256, score: ref.score }
                            })
                        }}>
                            <span className="inspector-crossref__title">{ref.title}</span>
                            <span className="inspector-crossref__score">{(ref.score * 100).toFixed(0)}%</span>
                        </button>
                    ))}
                </div>
            )}

            {/* Actions */}
            <div className="inspector-actions">
                {source.rel_path && (
                    <button className="inspector-action-btn inspector-action-btn--primary" onClick={() => onViewDoc(source)}>
                        View Document
                    </button>
                )}
                <button className="inspector-action-btn" onClick={() => copyText(source.snippet || '', 'quote')}>
                    {copied === 'quote' ? 'Copied!' : 'Copy Quote'}
                </button>
                <button className="inspector-action-btn" onClick={() => onPin(source)}>
                    Pin Source
                </button>
                {/* §5.9: Version history */}
                <button className="inspector-action-btn" onClick={() => setShowVersions(!showVersions)}>
                    Versions
                </button>
            </div>

            {/* §5.9: Version history panel */}
            {showVersions && (
                <div className="inspector-versions">
                    <div className="inspector-versions__title">Version History</div>
                    <div className="inspector-version-item inspector-version-item--current">
                        <span>Current version</span>
                        <span className="inspector-version-date">{source.year || 'Unknown'}</span>
                    </div>
                    <div className="inspector-versions__empty">No previous versions tracked</div>
                </div>
            )}
        </div>
    )
}

/** Comparison view for pinned sources */
function PinnedComparison({ sources, query, onRemove, onClear }: {
    sources: Source[]
    query: string
    onRemove: (sha: string) => void
    onClear: () => void
}) {
    return (
        <div className="inspector-comparison">
            <div className="inspector-comparison-header">
                <span>{sources.length} Pinned Sources</span>
                <button className="inspector-clear-btn" onClick={onClear}>Clear All</button>
            </div>
            <div className="inspector-comparison-grid">
                {sources.map((s, i) => (
                    <div key={`${s.sha256}-${s.chunk}-${i}`} className="inspector-comparison-card">
                        <div className="comparison-card-header">
                            <span className="comparison-card-title">{(s.title || 'Untitled').slice(0, 40)}</span>
                            <button className="comparison-card-remove" onClick={() => onRemove(s.sha256)}>x</button>
                        </div>
                        {(s.author || s.year) && (
                            <div className="comparison-card-meta">
                                {s.author && <span>{s.author.slice(0, 20)}</span>}
                                {s.year && <span>({s.year})</span>}
                            </div>
                        )}
                        <div className="comparison-card-score">
                            <div className="inspector-score-fill" style={{ width: `${Math.min(100, s.score * 100)}%` }} />
                            <span>{(s.score * 100).toFixed(0)}%</span>
                        </div>
                        <blockquote className="comparison-card-quote">
                            {highlightSnippet((s.snippet || '').slice(0, 300), query)}
                        </blockquote>
                    </div>
                ))}
            </div>
        </div>
    )
}

/** Export answer pack: answer + evidence + bibliography */
function ExportAnswerPack({ onClose }: { onClose: () => void }) {
    const messages = useEdithStore(s => s.messages)
    const [exporting, setExporting] = useState(false)
    const [exported, setExported] = useState(false)
    const [exportFormat, setExportFormat] = useState<'markdown' | 'latex' | 'docx'>('markdown') // §5.3: Multiple export formats

    const lastAnswer = useMemo((): ChatMessage | null => {
        for (let i = messages.length - 1; i >= 0; i--) {
            if (messages[i].role === 'assistant' && messages[i].sources && messages[i].sources!.length > 0) {
                return messages[i]
            }
        }
        return null
    }, [messages])

    const exportPack = useCallback(() => {
        if (!lastAnswer) return
        setExporting(true)

        const sources = lastAnswer.sources || []
        const bibliography = sources.map((s, i) => `[S${i + 1}] ${formatAPA(s)}`).join('\n')

        let pack: string
        if (exportFormat === 'latex') {
            // §5.3: LaTeX export
            pack = [
                '\\documentclass{article}',
                '\\begin{document}',
                '\\section{Answer}',
                lastAnswer.content,
                '',
                `\\section{Evidence (${sources.length} sources)}`,
                ...sources.map((s, i) => [
                    `\\subsection{S${i + 1}: ${s.title || 'Untitled'}}`,
                    s.author ? `Author: ${s.author}` : '',
                    `Relevance: ${(s.score * 100).toFixed(0)}\\%`,
                    '',
                    `\\begin{quote}${(s.snippet || '').slice(0, 500)}\\end{quote}`,
                ].filter(Boolean).join('\n')),
                '\\section{Bibliography}',
                ...sources.map((s, i) => `\\bibitem{s${i + 1}} ${formatAPA(s)}`),
                '\\end{document}',
            ].join('\n')
        } else {
            // Markdown export (default)
            pack = [
                '# Answer Pack',
                `Generated: ${new Date().toLocaleString()}`,
                '',
                '## Answer',
                lastAnswer.content,
                '',
                `## Evidence (${sources.length} sources)`,
                ...sources.map((s, i) => [
                    `### S${i + 1}: ${s.title || 'Untitled'}`,
                    s.author ? `Author: ${s.author}` : '',
                    s.year ? `Year: ${s.year}` : '',
                    `Relevance: ${(s.score * 100).toFixed(0)}%`,
                    '',
                    `> ${(s.snippet || '').slice(0, 500)}`,
                    '',
                ].filter(Boolean).join('\n')),
                '## Bibliography',
                bibliography,
            ].join('\n')
        }

        navigator.clipboard.writeText(pack)
        setExporting(false)
        setExported(true)
        setTimeout(() => setExported(false), 2000)
    }, [lastAnswer, exportFormat])

    if (!lastAnswer) return null

    return (
        <div className="export-pack">
            <div className="export-pack__header">
                <span>Export Answer Pack</span>
                <button className="inspector-close-btn" onClick={onClose}>x</button>
            </div>
            <div className="export-pack__info">
                Copies the last answer + all evidence snippets + bibliography to clipboard.
            </div>
            {/* §5.3: Format selector */}
            <div className="export-pack__formats">
                {(['markdown', 'latex'] as const).map(f => (
                    <button key={f} className={`export-format-btn ${exportFormat === f ? 'export-format-btn--active' : ''}`}
                        onClick={() => setExportFormat(f)}>
                        {f === 'markdown' ? ' Markdown' : ' LaTeX'}
                    </button>
                ))}
            </div>
            <button
                className="inspector-action-btn inspector-action-btn--primary"
                onClick={exportPack}
                disabled={exporting}
            >
                {exported ? 'Copied to clipboard!' : 'Copy Answer Pack'}
            </button>
        </div>
    )
}

export function InspectorPanel() {
    usePanelTracker('Inspector')

    // §SENSORY: Grounding Pebble — frosted preview card on force-click
    const [groundingPebble, setGroundingPebble] = useState<{ text: string; source: string; x: number; y: number } | null>(null)
    const forceClick = useForceClick((e: MouseEvent) => {
        const target = e.target as HTMLElement
        const citation = target.closest('.inspector-quote, .inspector-crossref')
        if (citation) {
            const text = citation.textContent || ''
            setGroundingPebble({
                text: text.slice(0, 200),
                source: 'Force-clicked source',
                x: e.clientX - 170,
                y: e.clientY - 220,
            })
            setTimeout(() => setGroundingPebble(null), 5000)
        }
    })

    // §SENSORY: P-value scan for current snippet
    const [pvalWarning, setPvalWarning] = useState<string | null>(null)

    // §LAUNCH: Claim extraction highlighting
    const [peerReviewResult, setPeerReviewResult] = useState<Record<string, any> | null>(null)
    const triggerPeerReview = async (text: string) => {
        try {
            const res = await fetch('/api/peer-review', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text }),
            })
            if (res.ok) setPeerReviewResult(await res.json())
        } catch { /* offline */ }
    }
    const [claimHighlights, setClaimHighlights] = useState<{ text: string; type: 'causal' | 'method' | 'data'; confidence: number }[]>([])
    // §LAUNCH: Methodology fingerprint
    const [methodFingerprint, setMethodFingerprint] = useState<{ estimator?: string; n?: number; dependent?: string; controls?: string[] } | null>(null)

    // §LAUNCH: Entity linking to Wikidata
    const [wikidataEntities, setWikidataEntities] = useState<{ name: string; qid: string; description: string }[]>([])
    const linkToWikidata = useCallback(async (text: string) => {
        try {
            const res = await fetch(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(text)}&language=en&limit=3&format=json&origin=*`)
            const data = await res.json()
            setWikidataEntities(data.search?.map((e: any) => ({ name: e.label, qid: e.id, description: e.description || '' })) || [])
        } catch { setWikidataEntities([]) }
    }, [])
    const { exportJSON, exportCSV } = useExport()
    const { selection, clearSelection, backendConnected, pinnedSources, addPinnedSource, removePinnedSource, clearPinned, activeQuery } = useEdithStore()

    const [fetchedContent, setFetchedContent] = useState<string | null>(null)
    const [loading, setLoading] = useState(false)
    const [showExport, setShowExport] = useState(false)
    const [viewingDoc, setViewingDoc] = useState<Source | null>(null)

    // §5.1: Annotations state
    const [annotations, setAnnotations] = useState<Annotation[]>(loadAnnotations)

    // §5.7: Zotero sync status
    const [zoteroSynced, setZoteroSynced] = useState(false)
    const [zoteroSyncing, setZoteroSyncing] = useState(false)

    // §5.10: Tab navigation
    const [activeTab, setInspectorTab] = useState<'detail' | 'annotations' | 'crossrefs'>('detail')

    const addAnnotation = (sourceId: string, text: string, note: string, color: string) => {
        const ann: Annotation = { id: `ann-${Date.now()}`, sourceId, text, note, color, created: Date.now() }
        const updated = [...annotations, ann]
        setAnnotations(updated)
        saveAnnotations(updated)
    }

    // §5.7: Zotero sync
    const syncToZotero = async () => {
        setZoteroSyncing(true)
        try {
            await fetch('/api/zotero/sync', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ sources: pinnedSources.map(s => ({ title: s.title, author: s.author, year: s.year })) }),
            })
            setZoteroSynced(true)
            setTimeout(() => setZoteroSynced(false), 3000)
        } catch {
            useEdithStore.getState().addToast('error', 'Zotero sync failed — check API key in settings')
        } finally { setZoteroSyncing(false) }
    }

    const onViewDoc = useCallback((s: Source) => {
        if (s.rel_path) setViewingDoc(s)
    }, [])

    const sourceFromSelection = useMemo((): Source | null => {
        if (!selection.id || selection.type !== 'citation') return null
        const m = selection.metadata
        return {
            title: selection.title || '',
            uri: (m.rel_path as string) || '',
            snippet: selection.content || '',
            source_type: 'file',
            rel_path: (m.rel_path as string) || '',
            file_name: (m.file_name as string) || '',
            sha256: selection.id || '',
            chunk: (m.chunk as number) ?? 0,
            page: (m.page as number) ?? null,
            section_heading: (m.section as string) || '',
            tier: null,
            doc_type: (m.doc_type as string) ?? null,
            author: (m.author as string) ?? null,
            year: (m.year as string) ?? null,
            score: (m.score as number) ?? 0,
            vector_score: (m.vector_score as number) ?? null,
            bm25_score: (m.bm25_score as number) ?? null,
            academic_topic: (m.academic_topic as string) ?? null,
        }
    }, [selection])

    // §CONTEXTUAL: Emit suggestions when viewing a source
    useEffect(() => {
        if (sourceFromSelection) {
            const title = (sourceFromSelection.title || '').slice(0, 30)
            emitSuggestions([
                { id: 'pd-audit', icon: 'ML', label: `Run forensic audit on "${title}"`, action: 'forensic', priority: 4 },
                { id: 'pd-cite', icon: 'Ci', label: 'View in citation network', action: 'map', priority: 3 },
                { id: 'pd-ask', icon: 'W', label: 'Ask Winnie about this paper', action: 'chat', priority: 2 },
                { id: 'pd-causal', icon: 'CL', label: 'Analyze causal claims', action: 'causal', priority: 1 },
            ])
        }
    }, [sourceFromSelection])

    useEffect(() => {
        if (!selection.id || !backendConnected) {
            setFetchedContent(null)
            return
        }
        if (selection.type === 'document' || selection.type === 'node') {
            setLoading(true)
            setFetchedContent(null)
            fetch(`/api/search?q=${encodeURIComponent(selection.id)}&limit=1`)
                .then(r => r.ok ? r.json() : null)
                .then(data => {
                    if (data?.results?.[0]?.snippet) {
                        setFetchedContent(data.results[0].snippet)
                    }
                })
                .catch(() => { })
                .finally(() => setLoading(false))
        }
    }, [selection.id, selection.type, backendConnected])

    // Full-screen document viewer overlay
    if (viewingDoc) {
        return (
            <div className="inspector-panel">
                <DocumentViewer
                    relPath={viewingDoc.rel_path}
                    fileName={viewingDoc.file_name || viewingDoc.title || 'document'}
                    initialPage={viewingDoc.page}
                    onClose={() => setViewingDoc(null)}
                />
            </div>
        )
    }

    // Show pinned sources comparison if any are pinned
    if (pinnedSources.length > 0) {
        return (
            <div className="inspector-panel">
                <div className="inspector-header">
                    <span>Inspector</span>
                    <div className="inspector-header-actions">
                        {/* §5.7: Zotero sync */}
                        <button className="inspector-action-btn inspector-action-btn--sm" onClick={syncToZotero} disabled={zoteroSyncing}>
                            {zoteroSynced ? ' Synced' : zoteroSyncing ? '⟳ Syncing...' : ' Zotero'}
                        </button>
                        <button className="inspector-action-btn inspector-action-btn--sm" onClick={() => setShowExport(!showExport)}>
                            Export
                        </button>
                        <button onClick={clearSelection} className="inspector-close-btn">x</button>
                    </div>
                </div>
                {showExport && <ExportAnswerPack onClose={() => setShowExport(false)} />}
                <PinnedComparison
                    sources={pinnedSources}
                    query={activeQuery}
                    onRemove={removePinnedSource}
                    onClear={clearPinned}
                />
                {sourceFromSelection && (
                    <>
                        <div className="inspector-divider" />
                        <SourceDetail source={sourceFromSelection} query={activeQuery} onPin={addPinnedSource} onViewDoc={onViewDoc}
                            annotations={annotations} onAddAnnotation={addAnnotation} />
                    </>
                )}
            </div>
        )
    }

    // Show citation source detail
    if (sourceFromSelection) {
        return (
            <div className="inspector-panel">
                <div className="inspector-header">
                    <span>Inspector</span>
                    <div className="inspector-header-actions">
                        {/* §5.10: Tab navigation */}
                        <div className="inspector-tabs">
                            {(['detail', 'annotations'] as const).map(tab => (
                                <button key={tab} className={`inspector-tab ${activeTab === tab ? 'inspector-tab--active' : ''}`}
                                    onClick={() => setInspectorTab(tab)}>
                                    {tab === 'detail' ? '' : ''}
                                </button>
                            ))}
                        </div>
                        <button className="inspector-action-btn inspector-action-btn--sm" onClick={syncToZotero} disabled={zoteroSyncing}>
                            {zoteroSynced ? ' Synced' : ' Zotero'}
                        </button>
                        <button className="inspector-action-btn inspector-action-btn--sm" onClick={() => setShowExport(!showExport)}>
                            Export
                        </button>
                        <button onClick={clearSelection} className="inspector-close-btn">x</button>
                    </div>
                </div>
                {showExport && <ExportAnswerPack onClose={() => setShowExport(false)} />}
                <div className="inspector-content">
                    {activeTab === 'detail' && (
                        <SourceDetail source={sourceFromSelection} query={activeQuery} onPin={addPinnedSource} onViewDoc={onViewDoc}
                            annotations={annotations} onAddAnnotation={addAnnotation} />
                    )}
                    {activeTab === 'annotations' && (
                        <div className="inspector-all-annotations">
                            <h3>All Annotations</h3>
                            {annotations.length === 0 ? (
                                <div className="inspector-empty-annotations">No annotations yet. Click on any snippet to annotate.</div>
                            ) : (
                                annotations.map(a => (
                                    <div key={a.id} className="inspector-annotation" style={{ borderLeftColor: a.color }}>
                                        <div className="inspector-annotation__note">{a.note}</div>
                                        <div className="inspector-annotation__text">{a.text}</div>
                                        <div className="inspector-annotation__date">{new Date(a.created).toLocaleDateString()}</div>
                                    </div>
                                ))
                            )}
                        </div>
                    )}
                </div>
            </div>
        )
    }

    // Show generic selection (graph node, document, etc.)
    if (selection.type) {
        const displayContent = selection.content || fetchedContent
        return (
            <div className="inspector-panel">
                <div className="inspector-header">
                    <span>Inspector</span>
                    <button onClick={clearSelection} className="inspector-close-btn">x</button>
                </div>
                <div className="inspector-content">
                    <div className="inspector-section">
                        <div className="inspector-type-badge">{selection.type}</div>
                        <div className="inspector-source-title">{selection.title || selection.id}</div>
                    </div>

                    {loading && (
                        <div className="inspector-section">
                            <div className="loading-dots"><span /><span /><span /></div>
                        </div>
                    )}

                    {displayContent && (
                        <div className="inspector-section">
                            <div className="inspector-section__title">Content</div>
                            <div className="inspector-section__body inspector-content-text">{displayContent}</div>
                        </div>
                    )}

                    {Object.keys(selection.metadata).length > 0 && (
                        <div className="inspector-meta-grid">
                            {Object.entries(selection.metadata).filter(([, v]) => v != null).map(([key, val]) => (
                                <div key={key} className="inspector-meta-item">
                                    <span className="inspector-meta-key">{key}</span>
                                    <span className="inspector-meta-val">{String(val)}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    <div className="inspector-actions">
                        <button className="inspector-action-btn" onClick={() => navigator.clipboard.writeText(displayContent || selection.title || '')}>
                            Copy
                        </button>
                    </div>
                </div>
            </div>
        )
    }

    // Empty state
    return (
        <div className="inspector-panel" {...forceClick}>
            {/* Grounding Pebble overlay */}
            {groundingPebble && (
                <div className="grounding-pebble" style={{ top: groundingPebble.y, left: groundingPebble.x }}
                    onClick={() => setGroundingPebble(null)}>
                    <div className="grounding-pebble__source">{groundingPebble.source}</div>
                    <div className="grounding-pebble__text">{groundingPebble.text}</div>
                </div>
            )}
            <div className="inspector-header">
                <span>Inspector</span>
                <button className="inspector-action-btn inspector-action-btn--sm" onClick={() => setShowExport(!showExport)}>
                    Export
                </button>
            </div>
            {showExport && <ExportAnswerPack onClose={() => setShowExport(false)} />}
            <div className="inspector-empty">
                <div className="inspector-empty__icon"></div>
                <div>Click a citation in chat to inspect it here</div>
                <div className="inspector-empty__hint">
                    Click [S#] badges or source chips — Cmd+click to compare
                </div>
            </div>
        </div>
    )
}
