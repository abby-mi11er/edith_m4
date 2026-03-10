import { useState, useEffect, useCallback } from 'react'
import { useEdithStore } from '../store'
import { usePanelTracker, useExport } from '../hooks/usePanelImprovements'

interface Dataset {
    sha256: string
    title: string
    doc_type: string | null
    topic: string | null
    year: string | number | null
    author: string | null
    project: string | null
    file_name: string
    chunk_count: number
}

interface DatasetMention {
    name: string
    mentioned_in: Array<{ title: string; sha256: string }>
    count: number
}

/* Format detection from file name */
function detectFormat(fileName: string): string {
    const ext = fileName.split('.').pop()?.toLowerCase()
    if (ext === 'csv' || ext === 'tsv') return 'CSV'
    if (ext === 'json' || ext === 'jsonl') return 'JSON'
    if (ext === 'sqlite' || ext === 'db' || ext === 'sqlite3') return 'SQLITE'
    if (ext === 'xlsx' || ext === 'xls') return 'EXCEL'
    if (ext === 'parquet') return 'PARQUET'
    return 'DATA'
}

/* File size formatting */
function formatSize(chunks: number): string {
    const estimatedKB = chunks * 4
    if (estimatedKB < 1024) return `${estimatedKB} KB`
    const mb = (estimatedKB / 1024).toFixed(1)
    return `${mb} MB`
}

/* Format-specific icon */
function FormatIcon({ format }: { format: string }) {
    switch (format) {
        case 'CSV':
            return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="8" y1="13" x2="16" y2="13" /><line x1="8" y1="17" x2="16" y2="17" /></svg>
        case 'JSON':
            return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1" /><path d="M16 3h1a2 2 0 0 1 2 2v5a2 2 0 0 0 2 2 2 2 0 0 0-2 2v5a2 2 0 0 1-2 2h-1" /></svg>
        case 'SQLITE':
            return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" /><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" /></svg>
        default:
            return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
    }
}

type SourceFilter = 'my' | 'shared' | 'cloud' | 'connected'

export default function DatasetsPanel() {
    usePanelTracker('Datasets')
    const { exportJSON, exportCSV } = useExport()
    const [datasets, setDatasets] = useState<Dataset[]>([])
    const [mentions, setMentions] = useState<DatasetMention[]>([])
    const [loading, setLoading] = useState(true)
    const [search, setSearch] = useState('')
    const [sourceFilter, setSourceFilter] = useState<SourceFilter>('my')
    const [typeFilter, setTypeFilter] = useState<Record<string, boolean>>({
        CSV: true,
        JSON: true,
        SQLITE: true,
        EXCEL: true,
        PARQUET: true,
        DATA: true,
    })
    const [selectedDataset, setSelectedDataset] = useState<Dataset | null>(null)
    const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')
    const setSelection = useEdithStore(s => s.setSelection)
    const setActiveTab = useEdithStore(s => s.setActiveTab)
    // §NEW: Dataset tools
    const [dsToolLoading, setDsToolLoading] = useState<string | null>(null)
    const [dsToolResult, setDsToolResult] = useState<string | null>(null)

    const fetchDatasets = useCallback(async () => {
        setLoading(true)
        try {
            const res = await fetch('/api/datasets')
            const data = await res.json()
            if (data.building) {
                setTimeout(fetchDatasets, 3000)
                return
            }
            const normalized = (data.datasets || []).map((raw: any, i: number): Dataset => {
                const inferredName = String(raw?.name || raw?.title || '').trim()
                const inferredFormat = String(raw?.format || '').trim().toLowerCase()
                const pathName = String(raw?.path || '').split('/').pop() || ''
                const fileName = String(
                    raw?.file_name
                    || pathName
                    || (inferredName ? `${inferredName}${inferredFormat ? `.${inferredFormat}` : ''}` : '')
                ).trim()
                const title = String(raw?.title || inferredName || fileName || `Dataset ${i + 1}`)
                const stableId = String(raw?.sha256 || raw?.id || `${title}:${fileName}:${i}`)
                return {
                    sha256: stableId,
                    title,
                    doc_type: raw?.doc_type || 'dataset',
                    topic: raw?.topic || raw?.class_name || null,
                    year: raw?.year || null,
                    author: raw?.author || null,
                    project: raw?.project || raw?.class_name || null,
                    file_name: fileName || title,
                    chunk_count: Number(raw?.chunk_count ?? raw?.file_count ?? 0) || 0,
                }
            })
            setDatasets(normalized)
            setMentions(data.mentions || [])
        } catch { /* */ }
        setLoading(false)
    }, [])

    useEffect(() => { fetchDatasets() }, [fetchDatasets])

    const openDoc = (sha256: string, title: string) => {
        setSelection({
            type: 'citation', id: sha256, title,
            content: null, metadata: { sha256 }
        })
    }

    /* Compute format counts */
    const formatCounts = datasets.reduce((acc, d) => {
        const f = detectFormat(d.file_name)
        acc[f] = (acc[f] || 0) + 1
        return acc
    }, {} as Record<string, number>)

    /* Filter datasets */
    const filteredDatasets = datasets.filter(d => {
        const format = detectFormat(d.file_name)
        const hasExplicitFormatFilter = Object.prototype.hasOwnProperty.call(typeFilter, format)
        if (hasExplicitFormatFilter && !typeFilter[format] && Object.values(typeFilter).some(v => v)) return false
        if (search && !(d.title || '').toLowerCase().includes(search.toLowerCase()) &&
            !(d.file_name || '').toLowerCase().includes(search.toLowerCase())) return false
        return true
    })

    /* Find mentions that reference the selected dataset */
    const selectedMentions = selectedDataset
        ? mentions.filter(m =>
            m.name.toLowerCase().includes(selectedDataset.title.toLowerCase()) ||
            selectedDataset.title.toLowerCase().includes(m.name.toLowerCase())
        )
        : []

    /* Estimate cloud usage */
    const totalChunks = datasets.reduce((a, d) => a + d.chunk_count, 0)
    const cloudPct = Math.min(Math.round((totalChunks / 5000) * 100), 100)

    return (
        <div role="region" data-panel-id="datasets" aria-label="Datasets" className="ds-layout">
            {/* LEFT SIDEBAR */}
            <aside className="ds-sidebar">
                <div className="ds-sidebar__section">
                    <div className="ds-sidebar__label">Sources</div>
                    <button className={`ds-sidebar__item ${sourceFilter === 'my' ? 'ds-sidebar__item--active' : ''}`}
                        onClick={() => setSourceFilter('my')}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="2" width="20" height="8" rx="2" /><rect x="2" y="14" width="20" height="8" rx="2" /><circle cx="6" cy="6" r="1" /><circle cx="6" cy="18" r="1" /></svg>
                        My Datasets
                    </button>
                    <button className={`ds-sidebar__item ${sourceFilter === 'shared' ? 'ds-sidebar__item--active' : ''}`}
                        onClick={() => setSourceFilter('shared')}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
                        Shared with me
                    </button>
                    <button className={`ds-sidebar__item ${sourceFilter === 'cloud' ? 'ds-sidebar__item--active' : ''}`}
                        onClick={() => setSourceFilter('cloud')}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" /></svg>
                        Cloud Storage
                    </button>
                    <button className={`ds-sidebar__item ${sourceFilter === 'connected' ? 'ds-sidebar__item--active' : ''}`}
                        onClick={() => setSourceFilter('connected')}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" /><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" /></svg>
                        Connected DBs
                    </button>
                </div>

                <div className="ds-sidebar__section">
                    <div className="ds-sidebar__label">Filter by Type</div>
                    {['CSV', 'JSON', 'SQLITE'].map(fmt => (
                        <label key={fmt} className="ds-sidebar__filter">
                            <input type="checkbox" checked={typeFilter[fmt] ?? false}
                                onChange={e => setTypeFilter(prev => ({ ...prev, [fmt]: e.target.checked }))} />
                            <span className={`ds-sidebar__check ds-sidebar__check--${fmt.toLowerCase()}`} />
                            {fmt} Files
                            <span className="ds-sidebar__count">
                                {String(formatCounts[fmt] || 0).padStart(2, '0')}
                            </span>
                        </label>
                    ))}
                </div>

                {/* Cloud Usage */}
                <div className="ds-cloud-usage">
                    <div className="ds-cloud-usage__header">
                        <span>Cloud Usage</span>
                        <span>{cloudPct}%</span>
                    </div>
                    <div className="ds-cloud-usage__bar">
                        <div className="ds-cloud-usage__fill" style={{ width: `${cloudPct}%` }} />
                    </div>
                </div>
            </aside>

            {/* CENTER — DATASET TABLE */}
            <div className="ds-main">
                <div className="ds-toolbar">
                    <div className="ds-toolbar__left">
                        <button className={`ds-view-btn ${viewMode === 'list' ? 'ds-view-btn--active' : ''}`}
                            onClick={() => setViewMode('list')}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" /></svg>
                        </button>
                        <button className={`ds-view-btn ${viewMode === 'grid' ? 'ds-view-btn--active' : ''}`}
                            onClick={() => setViewMode('grid')}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></svg>
                        </button>
                        <span className="ds-toolbar__count">Viewing {filteredDatasets.length} datasets</span>
                    </div>
                    <button className="ds-add-btn" onClick={() => { }}>+ Add Dataset</button>
                </div>

                {loading ? (
                    <div className="ds-empty">Loading datasets...</div>
                ) : filteredDatasets.length === 0 ? (
                    <div className="ds-empty">
                        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" /><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" /></svg>
                        <div>No datasets found</div>
                        <div className="ds-empty__hint">Index documents with datasets or add datasets manually</div>
                    </div>
                ) : (
                    <table className="ds-table">
                        <thead>
                            <tr>
                                <th className="ds-table__name-col">Name</th>
                                <th>Format</th>
                                <th>Size</th>
                                <th>Papers</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredDatasets.map(d => {
                                const format = detectFormat(d.file_name)
                                const relatedMentions = mentions.filter(m =>
                                    m.name.toLowerCase().includes(d.title.toLowerCase()) ||
                                    d.title.toLowerCase().includes(m.name.toLowerCase())
                                )
                                const paperCount = relatedMentions.reduce((a, m) => a + m.mentioned_in.length, 0)
                                return (
                                    <tr key={d.sha256}
                                        className={`ds-row ${selectedDataset?.sha256 === d.sha256 ? 'ds-row--selected' : ''}`}
                                        onClick={() => setSelectedDataset(d)}>
                                        <td className="ds-row__name">
                                            <FormatIcon format={format} />
                                            <span>{d.file_name || d.title}</span>
                                        </td>
                                        <td><span className={`ds-format-badge ds-format-badge--${format.toLowerCase()}`}>{format}</span></td>
                                        <td className="ds-row__size">{formatSize(d.chunk_count)}</td>
                                        <td className="ds-row__papers">{paperCount > 0 ? `${paperCount} papers` : '—'}</td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                )}
            </div>

            {/* RIGHT — DATASET PREVIEW */}
            {selectedDataset && (
                <div className="ds-preview">
                    <div className="ds-preview__header">
                        <div className="ds-preview__title">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
                            Dataset Preview
                        </div>
                        <div className="ds-preview__actions">
                            <button title="Download">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
                            </button>
                            <button onClick={() => setSelectedDataset(null)} title="Close">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                            </button>
                        </div>
                    </div>

                    <div className="ds-preview__info">
                        <div className="ds-preview__field">
                            <span className="ds-preview__field-label">File</span>
                            <span>{selectedDataset.file_name}</span>
                        </div>
                        <div className="ds-preview__field">
                            <span className="ds-preview__field-label">Format</span>
                            <span className={`ds-format-badge ds-format-badge--${detectFormat(selectedDataset.file_name).toLowerCase()}`}>
                                {detectFormat(selectedDataset.file_name)}
                            </span>
                        </div>
                        <div className="ds-preview__field">
                            <span className="ds-preview__field-label">Size</span>
                            <span>{formatSize(selectedDataset.chunk_count)}</span>
                        </div>
                        {selectedDataset.topic && (
                            <div className="ds-preview__field">
                                <span className="ds-preview__field-label">Topic</span>
                                <span>{selectedDataset.topic}</span>
                            </div>
                        )}
                        {selectedDataset.year && (
                            <div className="ds-preview__field">
                                <span className="ds-preview__field-label">Year</span>
                                <span>{selectedDataset.year}</span>
                            </div>
                        )}
                    </div>

                    {/* Papers that use this dataset */}
                    <div className="ds-preview__papers">
                        <div className="ds-preview__papers-title">Papers Using This Dataset</div>
                        {selectedMentions.length > 0 ? (
                            selectedMentions.flatMap(m => m.mentioned_in).map((p, i) => (
                                <div key={i} className="ds-preview__paper"
                                    onClick={() => openDoc(p.sha256, p.title)}>
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                                    <span>{p.title}</span>
                                </div>
                            ))
                        ) : (
                            <div className="ds-preview__no-papers">No linked papers found</div>
                        )}
                    </div>

                    <div className="ds-preview__footer">
                        <span>Chunks: {selectedDataset.chunk_count}</span>
                        <span>UTF-8 Encoded</span>
                    </div>

                    {/* §NEW: Dataset Tools */}
                    <div style={{ padding: '8px 16px', display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                        <button onClick={() => {
                            useEdithStore.getState().addMessage({
                                id: `msg-ds-${Date.now()}`, role: 'user',
                                content: `What insights can you provide about the dataset "${selectedDataset.title}" (${selectedDataset.file_name})?`,
                                timestamp: Date.now(),
                            })
                            setActiveTab('chat')
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>
                            Ask Winnie
                        </button>
                        <button onClick={async () => {
                            setDsToolLoading('health')
                            try { const r = await fetch('/api/index/health'); const d = await r.json(); setDsToolResult(`Index: ${d.status || 'ok'}, Collections: ${d.collections || '?'}`) } catch { setDsToolResult('Health check unavailable') }
                            setDsToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }} disabled={dsToolLoading === 'health'}>
                            {dsToolLoading === 'health' ? '...' : ' Health'}
                        </button>
                        <button onClick={async () => {
                            setDsToolLoading('entities')
                            try { const r = await fetch('/api/pipelines/extract-entities', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: selectedDataset.title }) }); const d = await r.json(); setDsToolResult(`Entities: ${d.entities?.map((e: any) => e.text || e).join(', ') || 'none'}`) } catch { setDsToolResult('Extraction unavailable') }
                            setDsToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }} disabled={dsToolLoading === 'entities'}>
                            {dsToolLoading === 'entities' ? '...' : ' Entities'}
                        </button>
                        <button onClick={async () => {
                            setDsToolLoading('dedup')
                            try { const r = await fetch('/api/sources/dedup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: selectedDataset.title }) }); const d = await r.json(); setDsToolResult(d.duplicates?.length > 0 ? `${d.duplicates.length} duplicates` : 'No duplicates') } catch { setDsToolResult('Dedup unavailable') }
                            setDsToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }} disabled={dsToolLoading === 'dedup'}>
                            {dsToolLoading === 'dedup' ? '...' : ' Dedup'}
                        </button>
                        <button onClick={async () => {
                            setDsToolLoading('reindex')
                            try { await fetch('/api/index/run', { method: 'POST' }); setDsToolResult('Re-indexing started!') } catch { setDsToolResult('Re-index unavailable') }
                            setDsToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }} disabled={dsToolLoading === 'reindex'}>
                            {dsToolLoading === 'reindex' ? '...' : ' Re-index'}
                        </button>
                        <button onClick={async () => {
                            setDsToolLoading('lang')
                            try { const r = await fetch('/api/detect-language', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: selectedDataset.title }) }); const d = await r.json(); setDsToolResult(`Language: ${d.language || d.lang || 'unknown'}`) } catch { setDsToolResult('Detection unavailable') }
                            setDsToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }} disabled={dsToolLoading === 'lang'}>
                            {dsToolLoading === 'lang' ? '...' : ' Language'}
                        </button>
                        <button onClick={async () => {
                            setDsToolLoading('upload')
                            try { await fetch('/api/library/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: selectedDataset.title, source: selectedDataset.file_name }) }); setDsToolResult('Upload queued!') } catch { setDsToolResult('Upload unavailable') }
                            setDsToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }} disabled={dsToolLoading === 'upload'}>
                            {dsToolLoading === 'upload' ? '...' : ' Upload'}
                        </button>
                        <button onClick={async () => {
                            setDsToolLoading('export')
                            try { const meta = { title: selectedDataset.title, source: selectedDataset.file_name, type: selectedDataset.doc_type, chunks: selectedDataset.chunk_count }; navigator.clipboard.writeText(JSON.stringify(meta, null, 2)); setDsToolResult('Metadata copied!') } catch { setDsToolResult('Export failed') }
                            setDsToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }} disabled={dsToolLoading === 'export'}>
                            {dsToolLoading === 'export' ? '...' : ' Export Meta'}
                        </button>
                        <button onClick={async () => {
                            setDsToolLoading('kg')
                            try { const r = await fetch('/api/kg/stats'); const d = await r.json(); setDsToolResult(`KG: ${d.total_nodes || 0} nodes, ${d.total_edges || 0} edges — ${d.communities || '?'} clusters`) } catch { setDsToolResult('KG unavailable') }
                            setDsToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }} disabled={dsToolLoading === 'kg'}>
                            {dsToolLoading === 'kg' ? '...' : ' KG Cross-Ref'}
                        </button>
                        <button onClick={async () => {
                            setDsToolLoading('ingest')
                            try {
                                const res = await fetch('/api/pipelines/ingest-papers', {
                                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ topic: selectedDataset.title, limit: 10 }),
                                })
                                const d = await res.json()
                                setDsToolResult(`Ingested ${d.ingested || 0} papers for "${selectedDataset.title}"`)
                            } catch { setDsToolResult('Bulk ingest unavailable') }
                            setDsToolLoading(null)
                        }} style={{ fontSize: 10, padding: '4px 8px', border: '1px solid var(--border-primary)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }} disabled={dsToolLoading === 'ingest'}>
                            {dsToolLoading === 'ingest' ? '...' : ' Bulk Ingest Papers'}
                        </button>
                    </div>
                    {dsToolResult && (
                        <div style={{ margin: '0 16px 8px', padding: 6, background: 'var(--bg-secondary)', borderRadius: 6, fontSize: 11 }}>
                            {dsToolResult}
                            <button onClick={() => setDsToolResult(null)} style={{ float: 'right', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)' }}>×</button>
                        </div>
                    )}
                </div>
            )}

            {/* STATUS BAR */}
            <div className="ds-status-bar">
                <span>All Systems Operational</span>
                <span>Connected: Local Vault</span>
                <span>Datasets: {datasets.length}</span>
                <span>V.1.0.4-Stable</span>
            </div>
        </div>
    )
}
