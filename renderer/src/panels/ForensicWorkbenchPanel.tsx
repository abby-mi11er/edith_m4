/**
 * Forensic Workbench — Molecular Methodology Lab
 * ════════════════════════════════════════════════════
 * Visual face of paper_deconstructor.py, method_lab.py,
 * and causal_raytracing.py.
 *
 * Three sections:
 * 1. Raytracing Viewer — click a claim, ray connects to Stata output
 * 2. Method Sandbox — drag sliders, background glows by significance
 * 3. Entity Cloud — authors/datasets as draggable glass chips
 */

import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import '../styles/forensic-workbench.css'
import '../styles/citadel-light.css'
import { usePanelTracker, useExport } from '../hooks/usePanelImprovements'
import { useVariableScrub } from '../hooks/useGestureEngine'
import { useHapticFeedback } from '../hooks/useGestureEngine'
import { emitSuggestions, type Suggestion } from '../components/SuggestionsBar'

/* ─── Types ────────────────────────────────────────────────────── */

interface ExtractedCitation {
    author: string
    year: number
    raw_text: string
    context: string
    in_vault: boolean
    vault_path: string
}

interface ExtractedDataset {
    name: string
    known: boolean
    full_name: string
    variables_mentioned: string[]
    bolt_available: boolean
    bolt_path: string
    context: string
}

interface ExtractedEstimator {
    estimator_id: string
    label: string
    family: string
    confidence: number
    assumptions: string[]
    context: string
}

interface CausalClaim {
    id: string
    text: string
    x: number
    y: number
    estimator: string
    strength: number
}

interface SandboxState {
    coefficients: Record<string, number>
    pvalue: number
    significance: 'high' | 'mid' | 'low'
    estimator: ExtractedEstimator | null
}

interface ForensicData {
    paper_title: string
    citations: ExtractedCitation[]
    datasets: ExtractedDataset[]
    estimators: ExtractedEstimator[]
    claims: CausalClaim[]
    sandbox: SandboxState
}

interface SniperVerdict {
    audit: string
    claim: string
    finding: string
    result: 'PASS' | 'FAIL' | 'WARNING'
}

interface ComparedPaper {
    sha256: string
    title: string
    author: string
    year: string
    method: string
    topic: string
    estimators: ExtractedEstimator[]
    datasets: ExtractedDataset[]
    citations_count: number
    claims: CausalClaim[]
}

interface Disagreement {
    type: string
    finding: string
    snippet?: string
    severity: string
}

interface CompareResult {
    papers: ComparedPaper[]
    disagreements: Disagreement[]
    count: number
}

interface SniperBriefing {
    timestamp: string
    elapsed_seconds: number
    tactical_summary: {
        verdicts: SniperVerdict[]
        fails: number
        warnings: number
        overall: string
    }
    stages: Record<string, any>
}

const DEFAULT_SANDBOX: SandboxState = {
    coefficients: { bandwidth: 0.5, treatment: 0.3, cluster: 0.7 },
    pvalue: 0.042,
    significance: 'high',
    estimator: null,
}

function normalizeSandbox(raw: any): SandboxState {
    const source = (raw && typeof raw === 'object') ? raw : {}
    const sourceCoeffs = source.coefficients && typeof source.coefficients === 'object'
        ? source.coefficients
        : null

    const variables = source.variables && typeof source.variables === 'object'
        ? source.variables
        : null

    const coeffs: Record<string, number> = {}
    if (sourceCoeffs) {
        for (const [k, v] of Object.entries(sourceCoeffs)) {
            const n = Number(v)
            if (Number.isFinite(n)) coeffs[k] = n
        }
    } else if (variables) {
        for (const [k, v] of Object.entries(variables)) {
            const n = Number((v as any)?.coefficient)
            if (Number.isFinite(n)) coeffs[k] = n
        }
    }

    const coefficients = Object.keys(coeffs).length > 0 ? coeffs : { ...DEFAULT_SANDBOX.coefficients }

    const pvalueCandidate = Number(source.pvalue)
    const pvalue = Number.isFinite(pvalueCandidate) && pvalueCandidate > 0 && pvalueCandidate < 1
        ? pvalueCandidate
        : DEFAULT_SANDBOX.pvalue

    const significance = pvalue < 0.05 ? 'high' : pvalue < 0.10 ? 'mid' : 'low'

    return {
        coefficients,
        pvalue,
        significance,
        estimator: source.estimator ?? null,
    }
}

function normalizeClaims(rawClaims: any[]): CausalClaim[] {
    if (!Array.isArray(rawClaims)) return []
    const n = Math.max(rawClaims.length, 1)
    const claims: CausalClaim[] = []
    for (let i = 0; i < rawClaims.length; i++) {
        const c = rawClaims[i]
        if (!c || typeof c !== 'object') continue
        const text = String(c.text ?? c.claim ?? c.finding ?? '').trim()
        if (!text) continue
        const xRaw = Number(c.x)
        const yRaw = Number(c.y)
        const angle = (2 * Math.PI * i) / n
        claims.push({
            id: String(c.id ?? `claim-${i + 1}`),
            text,
            x: Number.isFinite(xRaw) ? xRaw : Math.round(25 + Math.cos(angle) * 18),
            y: Number.isFinite(yRaw) ? yRaw : Math.round(50 + Math.sin(angle) * 22),
            estimator: String(c.estimator ?? c.method ?? ''),
            strength: Number.isFinite(Number(c.strength)) ? Number(c.strength) : 0.5,
        })
    }
    return claims
}

function normalizeForensicData(raw: any): ForensicData {
    const source = (raw && typeof raw === 'object') ? raw : {}
    const estimators = Array.isArray(source.estimators) ? source.estimators : []
    for (const est of estimators) {
        if (est && typeof est === 'object' && !Array.isArray(est.assumptions)) {
            est.assumptions = []
        }
    }
    return {
        paper_title: String(source.paper_title ?? source.title ?? ''),
        citations: Array.isArray(source.citations) ? source.citations : [],
        datasets: Array.isArray(source.datasets) ? source.datasets : [],
        estimators,
        claims: normalizeClaims(Array.isArray(source.claims) ? source.claims : []),
        sandbox: normalizeSandbox(source.sandbox),
    }
}

/* ─── Component ────────────────────────────────────────────────── */

export function ForensicWorkbenchPanel() {
    usePanelTracker('Forensic')
    const { exportJSON, exportCSV } = useExport()
    const [data, setData] = useState<ForensicData | null>(null)
    const [activeClaimId, setActiveClaimId] = useState<string | null>(null)
    const [sandbox, setSandbox] = useState<SandboxState>({ ...DEFAULT_SANDBOX })
    const [loading, setLoading] = useState(false)
    const canvasRef = useRef<HTMLDivElement>(null)

    // §TOUCH-5: P-value finger scrubbing
    const pScrub = useVariableScrub(sandbox.pvalue, 0.001, 0.999, 0.3)
    const [residuals, setResiduals] = useState<{ x: number; y: number }[] | null>(null)
    const [showResiduals, setShowResiduals] = useState(false)
    const haptic = useHapticFeedback()
    const scrubTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

    // §SNIPER: Methodological Sniper state
    const [sniperResult, setSniperResult] = useState<SniperBriefing | null>(null)
    const [sniperLoading, setSniperLoading] = useState(false)
    const [sniperStage, setSniperStage] = useState('')
    const [dragOver, setDragOver] = useState(false)

    // §GAP1: Comparative Mode
    const [compareMode, setCompareMode] = useState(false)
    const [compareShas, setCompareShas] = useState<string[]>([])
    const [compareResult, setCompareResult] = useState<CompareResult | null>(null)
    const [compareLoading, setCompareLoading] = useState(false)
    const [libraryPapers, setLibraryPapers] = useState<{ sha256: string; title: string }[]>([])

    // §AUTOPILOT #3: Related Papers
    const [relatedPapers, setRelatedPapers] = useState<{ sha256: string; title: string; author: string; method: string; relevance: number; reason: string }[]>([])
    const [showRelated, setShowRelated] = useState(false)

    // §AUTOPILOT #6: Session Snapshots
    const [snapshotName, setSnapshotName] = useState('')
    const [snapshotList, setSnapshotList] = useState<{ id: string; name: string; date: string }[]>([])
    const [showSnapshots, setShowSnapshots] = useState(false)

    // Sync scrubbed p-value back into sandbox + fetch residuals on stop
    useEffect(() => {
        if (pScrub.scrubbing) {
            const pval = pScrub.value
            const sig = pval < 0.05 ? 'high' as const : pval < 0.10 ? 'mid' as const : 'low' as const
            setSandbox(prev => ({ ...prev, pvalue: pval, significance: sig }))
            haptic.trigger('light')
            if (scrubTimerRef.current) clearTimeout(scrubTimerRef.current)
            scrubTimerRef.current = setTimeout(async () => {
                try {
                    const res = await fetch('/api/forensic/sandbox', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ coefficients: sandbox.coefficients, target_pvalue: pval }),
                    })
                    if (res.ok) {
                        const data = await res.json()
                        if (data.residuals) {
                            setResiduals(data.residuals)
                            setShowResiduals(true)
                            setTimeout(() => setShowResiduals(false), 3000)
                        }
                    }
                } catch { /* offline */ }
            }, 400)
        }
    }, [pScrub.scrubbing, pScrub.value])

    /* ── Polling ─────────────────────────────────────────────── */

    const fetchForensicState = useCallback(async () => {
        try {
            const res = await fetch('/api/forensic/state')
            if (res.ok) {
                const json = await res.json()
                const normalized = normalizeForensicData(json)
                setData(normalized)
                setSandbox(normalized.sandbox)
            }
        } catch { /* offline */ }
    }, [])

    useEffect(() => {
        fetchForensicState()
        const id = setInterval(fetchForensicState, 8000)
        return () => clearInterval(id)
    }, [])

    // §GAP1: Load library papers for comparison selection
    useEffect(() => {
        fetch('/api/library').then(r => r.json()).then(d => {
            const docs = Array.isArray(d?.docs) ? d.docs : Array.isArray(d?.documents) ? d.documents : Array.isArray(d?.library) ? d.library : []
            setLibraryPapers(docs.slice(0, 50).map((doc: any) => ({
                sha256: doc.sha256 || doc.id || '',
                title: doc.title || doc.source_file || 'Untitled',
            })).filter((d: any) => d.sha256))
        }).catch(() => { })
    }, [])

    // §AUTOPILOT #3: Fetch related papers when forensic data changes
    useEffect(() => {
        if (!data?.paper_title) return
        const sha = (data as any)?.sha256 || ''
        if (!sha) return
        fetch('/api/recommend/papers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sha256: sha, max: 5 }),
        }).then(r => r.json()).then(d => {
            if (Array.isArray(d?.recommendations)) setRelatedPapers(d.recommendations)
        }).catch(() => { })
    }, [data?.paper_title])

    // §AUTOPILOT #6: Fetch session snapshots
    useEffect(() => {
        fetch('/api/session/snapshots').then(r => r.json()).then(d => {
            if (Array.isArray(d?.snapshots)) setSnapshotList(d.snapshots.map((s: any) => ({
                id: s.id || s.name, name: s.name, date: s.date || '',
            })))
        }).catch(() => { })
    }, [])

    const handleCompare = useCallback(async () => {
        if (compareShas.length < 2) return
        setCompareLoading(true)
        try {
            const res = await fetch('/api/forensic/compare', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ papers: compareShas }),
            })
            if (res.ok) {
                const result = await res.json()
                setCompareResult(result)
            }
        } catch { /* offline */ }
        setCompareLoading(false)
    }, [compareShas])

    /* ── Semantic Drift — §WIRE ──────────────────────────────── */
    const [driftReport, setDriftReport] = useState<{ concept: string; drift_score: number; direction: string }[]>([])

    useEffect(() => {
        fetch('/api/drift/report').then(r => r.json()).then(d => {
            if (Array.isArray(d?.report?.drifts)) setDriftReport(d.report.drifts)
        }).catch(() => { /* offline */ })
    }, [])

    /* ── Actions ─────────────────────────────────────────────── */

    const handleClaimClick = useCallback((claimId: string) => {
        setActiveClaimId(prev => prev === claimId ? null : claimId)
        // §HAPTIC: Tactile click on claim boundary selection
        if ((window as any).edithDesktop?.haptic) {
            (window as any).edithDesktop.haptic('medium')
        }
    }, [])

    const handleSliderChange = useCallback(async (name: string, value: number) => {
        // §HAPTIC: Light tick on coefficient adjustment
        if ((window as any).edithDesktop?.haptic) {
            (window as any).edithDesktop.haptic('light')
        }
        const newCoeffs = { ...sandbox.coefficients, [name]: value }

        // Compute simulated p-value from coefficients
        const avg = Object.values(newCoeffs).reduce((a, b) => a + b, 0) / Object.keys(newCoeffs).length
        const pval = Math.max(0.001, Math.min(0.999, 0.05 + (0.5 - avg) * 0.3 + Math.random() * 0.02))
        const sig = pval < 0.05 ? 'high' : pval < 0.10 ? 'mid' : 'low'

        setSandbox(prev => ({ ...prev, coefficients: newCoeffs, pvalue: pval, significance: sig }))

        try {
            await fetch('/api/forensic/sandbox', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ coefficients: newCoeffs }),
            })
        } catch { /* offline */ }
    }, [sandbox])

    const handleUpload = useCallback(async () => {
        setLoading(true)
        // Trigger deconstruction for the currently focused paper
        try {
            const res = await fetch('/api/forensic/deconstruct', { method: 'POST' })
            if (res.ok) {
                const json = await res.json()
                setData(json)
            }
        } catch { /* offline */ }
        setLoading(false)
    }, [])

    /* ── §SNIPER: Fire the Sniper ────────────────────────────── */

    const handleSniperAudit = useCallback(async (pdfPath?: string) => {
        setSniperLoading(true)
        setSniperResult(null)
        setSniperStage('Extracting causal structure...')
        try {
            const body: Record<string, any> = {}
            if (pdfPath) {
                body.pdf_path = pdfPath
            } else if (data?.paper_title) {
                // Use the currently loaded paper
                body.paper_text = data.claims?.map(c => c.text).join(' ') || ''
            }

            setSniperStage('Running sensitivity analysis...')
            const res = await fetch('/api/sniper/audit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...body, n_simulations: 500 }),
            })
            if (res.ok) {
                const result = await res.json()
                setSniperResult(result)
                setSniperStage('')
                haptic.trigger('heavy')

                // §CONTEXTUAL: After audit, suggest follow-up tools
                const auditSuggestions: Suggestion[] = [
                    { id: 'fw-socratic', icon: 'So', label: 'Debate findings in Socratic Chamber', action: 'socratic', priority: 4 },
                    { id: 'fw-causal', icon: 'CL', label: 'Test claims in Causal Lab', action: 'causal', priority: 3 },
                    { id: 'fw-cite', icon: 'Ci', label: 'View citation network', action: 'map', priority: 2 },
                    { id: 'fw-ask', icon: 'W', label: 'Ask Winnie about methodology', action: 'chat', priority: 1 },
                ]
                emitSuggestions(auditSuggestions)
            } else {
                setSniperStage('Audit failed')
            }
        } catch { setSniperStage('Offline') }
        setSniperLoading(false)
    }, [data, haptic])

    const handleSniperDefend = useCallback(async () => {
        setSniperLoading(true)
        setSniperResult(null)
        setSniperStage('Self-auditing your draft...')
        try {
            const res = await fetch('/api/sniper/defend', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    paper_text: data?.claims?.map(c => c.text).join(' ') || '',
                    n_simulations: 1000,
                }),
            })
            if (res.ok) {
                const result = await res.json()
                setSniperResult(result)
                setSniperStage('')
            }
        } catch { setSniperStage('Offline') }
        setSniperLoading(false)
    }, [data])

    const handleDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault()
        setDragOver(false)
        const files = e.dataTransfer?.files
        if (files?.[0]) {
            const path = (files[0] as any).path || files[0].name
            if (path.endsWith('.pdf')) {
                handleSniperAudit(path)
            }
        }
    }, [handleSniperAudit])

    /* ── Derived ─────────────────────────────────────────────── */

    const activeClaim = useMemo(() =>
        data?.claims?.find(c => c.id === activeClaimId) || null,
        [data, activeClaimId])

    const sigClass = sandbox.significance === 'high' ? 'method-sandbox--sig-high' :
        sandbox.significance === 'mid' ? 'method-sandbox--sig-mid' :
            'method-sandbox--sig-low'

    const pvalClass = sandbox.pvalue < 0.05 ? 'method-sandbox__pvalue-num--sig' :
        sandbox.pvalue < 0.10 ? 'method-sandbox__pvalue-num--marginal' :
            'method-sandbox__pvalue-num--insig'

    /* ── Render ──────────────────────────────────────────────── */

    return (
        <div role="region" data-panel-id="forensic" aria-label="Forensic Workbench" className="forensic-workbench citadel-light">
            {/* ── Header ──────────────────────────────────────── */}
            <div className="forensic-workbench__header">
                <div>
                    <div className="forensic-workbench__title">Methods Lab</div>
                    <div className="forensic-workbench__paper-name">
                        {data?.paper_title || 'No paper loaded'}
                    </div>
                </div>
                <button
                    className="forensic-workbench__upload"
                    onClick={handleUpload}
                    disabled={loading}
                >
                    {loading ? 'Deconstructing…' : ' Deconstruct'}
                </button>
                <button
                    className="forensic-workbench__upload"
                    onClick={() => { setCompareMode(!compareMode); setCompareResult(null) }}
                    style={{ marginLeft: 6, opacity: compareMode ? 1 : 0.6, background: compareMode ? 'rgba(99,102,241,0.2)' : undefined }}
                >
                    {compareMode ? '✕ Exit Compare' : 'Compare'}
                </button>
            </div>

            {/* §GAP1: Comparative Mode — Paper Selector + Side-by-Side */}
            {compareMode && (
                <div style={{
                    background: 'rgba(99,102,241,0.06)', borderRadius: 10,
                    border: '1px solid rgba(99,102,241,0.2)', padding: 16, marginBottom: 16,
                }}>
                    <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: '#818cf8' }}>Side-by-Side Comparison</div>
                    <div style={{ fontSize: 11, opacity: 0.6, marginBottom: 10 }}>Select 2-3 papers from your library:</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 10, maxHeight: 120, overflowY: 'auto' }}>
                        {libraryPapers.map(p => (
                            <button
                                key={p.sha256}
                                onClick={() => {
                                    setCompareShas(prev =>
                                        prev.includes(p.sha256)
                                            ? prev.filter(s => s !== p.sha256)
                                            : prev.length < 3 ? [...prev, p.sha256] : prev
                                    )
                                }}
                                style={{
                                    fontSize: 10, padding: '3px 8px', borderRadius: 4, cursor: 'pointer',
                                    border: compareShas.includes(p.sha256) ? '1px solid #6366f1' : '1px solid rgba(255,255,255,0.1)',
                                    background: compareShas.includes(p.sha256) ? 'rgba(99,102,241,0.2)' : 'rgba(255,255,255,0.03)',
                                    color: 'var(--text-primary)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                }}
                            >
                                {p.title.length > 40 ? p.title.slice(0, 40) + '…' : p.title}
                            </button>
                        ))}
                        {libraryPapers.length === 0 && <span style={{ fontSize: 11, opacity: 0.4 }}>No papers in library</span>}
                    </div>
                    <button
                        onClick={handleCompare}
                        disabled={compareShas.length < 2 || compareLoading}
                        style={{
                            padding: '6px 16px', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                            background: compareShas.length >= 2 ? 'linear-gradient(135deg, #6366f1, #a855f7)' : 'rgba(255,255,255,0.05)',
                            color: compareShas.length >= 2 ? 'white' : 'rgba(255,255,255,0.3)',
                            border: 'none',
                        }}
                    >
                        {compareLoading ? 'Comparing…' : `Compare ${compareShas.length} Papers`}
                    </button>

                    {/* Comparison Results */}
                    {compareResult && (
                        <div style={{ marginTop: 16 }}>
                            {compareResult.disagreements.length > 0 && (
                                <div style={{ marginBottom: 12 }}>
                                    <div style={{ fontSize: 11, fontWeight: 600, marginBottom: 6, opacity: 0.7 }}>DISAGREEMENTS</div>
                                    {compareResult.disagreements.map((d, i) => (
                                        <div key={i} style={{
                                            padding: '6px 10px', borderRadius: 6, marginBottom: 4, fontSize: 11,
                                            background: d.severity === 'warning' ? 'rgba(245,158,11,0.1)' : 'rgba(99,102,241,0.08)',
                                            border: `1px solid ${d.severity === 'warning' ? 'rgba(245,158,11,0.3)' : 'rgba(99,102,241,0.15)'}`,
                                        }}>
                                            <span style={{ fontWeight: 600 }}>{d.type}</span>
                                            <span style={{ marginLeft: 8, opacity: 0.8 }}>{d.finding}</span>
                                            {d.snippet && <div style={{ marginTop: 4, fontSize: 10, opacity: 0.5, fontStyle: 'italic' }}>"{d.snippet}"</div>}
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Side-by-Side Columns */}
                            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${compareResult.papers.length}, 1fr)`, gap: 8 }}>
                                {compareResult.papers.map((p, i) => (
                                    <div key={i} style={{
                                        background: 'rgba(0,0,0,0.2)', borderRadius: 8, padding: 10,
                                        border: '1px solid rgba(255,255,255,0.06)',
                                    }}>
                                        <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 6, lineHeight: 1.3 }}>
                                            {p.title || 'Unknown'}
                                        </div>
                                        <div style={{ fontSize: 10, opacity: 0.5, marginBottom: 8 }}>
                                            {p.author} {p.year && `(${p.year})`}
                                        </div>
                                        <div style={{ fontSize: 10, marginBottom: 4 }}>
                                            <span style={{ fontWeight: 600 }}>Method:</span>{' '}
                                            <span style={{ color: '#6366f1' }}>{p.method || '—'}</span>
                                        </div>
                                        <div style={{ fontSize: 10, marginBottom: 4 }}>
                                            <span style={{ fontWeight: 600 }}>Topic:</span> {p.topic || '—'}
                                        </div>
                                        <div style={{ fontSize: 10, marginBottom: 4 }}>
                                            <span style={{ fontWeight: 600 }}>Citations:</span> {p.citations_count}
                                        </div>
                                        {p.estimators?.length > 0 && (
                                            <div style={{ fontSize: 10, marginBottom: 4 }}>
                                                <span style={{ fontWeight: 600 }}>Estimators:</span>{' '}
                                                {p.estimators.map(e => e.label || e.estimator_id).join(', ')}
                                            </div>
                                        )}
                                        {p.datasets?.length > 0 && (
                                            <div style={{ fontSize: 10, marginBottom: 4 }}>
                                                <span style={{ fontWeight: 600 }}>Datasets:</span>{' '}
                                                {p.datasets.map(d => d.name).join(', ')}
                                            </div>
                                        )}
                                        {p.claims?.length > 0 && (
                                            <div style={{ marginTop: 6 }}>
                                                <div style={{ fontSize: 9, fontWeight: 600, opacity: 0.5, marginBottom: 3 }}>TOP CLAIMS</div>
                                                {p.claims.slice(0, 3).map((c, j) => (
                                                    <div key={j} style={{ fontSize: 9, opacity: 0.7, marginBottom: 2, lineHeight: 1.3 }}>
                                                        • {c.text.length > 80 ? c.text.slice(0, 80) + '…' : c.text}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {!data ? (
                /* ── Empty State ────────────────────────────────── */
                <div className="forensic-workbench__empty">
                    <div className="forensic-workbench__empty-icon"></div>
                    <div className="forensic-workbench__empty-text">
                        No paper loaded
                    </div>
                    <div className="forensic-workbench__empty-hint">
                        Click a paper in the Library, then press Deconstruct
                    </div>
                </div>
            ) : (
                <>
                    {/* ── § 1. Raytracing Viewer ──────────────────── */}
                    <div className="raytracing-viewer">
                        <div className="raytracing-viewer__title">Citation Ray-Tracing</div>
                        <div className="raytracing-viewer__canvas" ref={canvasRef}>
                            {/* SVG ray beams */}
                            <svg>
                                {(data.claims || []).map(claim => (
                                    <line
                                        key={`ray-${claim.id}`}
                                        className={`ray-beam ${activeClaimId === claim.id ? 'ray-beam--active' : ''} ${claim.strength < 0.5 ? 'ray-beam--contradiction' : ''}`}
                                        x1={`${claim.x}%`}
                                        y1={`${claim.y}%`}
                                        x2="85%"
                                        y2="50%"
                                    />
                                ))}
                            </svg>

                            {/* Claim nodes */}
                            {(data.claims || []).map(claim => (
                                <div
                                    key={claim.id}
                                    className={`ray-claim ${activeClaimId === claim.id ? 'ray-claim--active' : ''}`}
                                    style={{ left: `${claim.x}%`, top: `${claim.y}%` }}
                                    onClick={() => handleClaimClick(claim.id)}
                                    title={claim.text}
                                >
                                    {claim.text.length > 40 ? claim.text.slice(0, 40) + '…' : claim.text}
                                </div>
                            ))}

                            {/* Target node (Stata output) */}
                            {activeClaim && (
                                <div className="ray-target" style={{ top: '40%' }}>
                                    {activeClaim.estimator} → p = {sandbox.pvalue.toFixed(3)}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* ── § 2. Method Sandbox ────────────────────── */}
                    <div className={`method-sandbox ${sigClass}`}>
                        <div className="method-sandbox__title">Method Sandbox</div>

                        {/* Estimator badge */}
                        {data.estimators?.[0] && (
                            <div className="method-sandbox__estimator">
                                <span className={`method-sandbox__estimator-badge method-sandbox__estimator-badge--${data.estimators[0].family === 'quasi_experimental' ? 'quasi' : data.estimators[0].family === 'nested' ? 'nested' : 'linear'}`}>
                                    {data.estimators[0].label}
                                </span>
                                <span style={{ fontSize: 10, opacity: 0.5 }}>
                                    {(data.estimators[0].confidence * 100).toFixed(0)}% match
                                </span>
                            </div>
                        )}

                        {/* Coefficient sliders */}
                        {Object.entries(sandbox.coefficients || {}).map(([name, value]) => (
                            <div key={name} className="coeff-slider">
                                <span className="coeff-slider__label">{name}</span>
                                <input
                                    type="range"
                                    className="coeff-slider__input"
                                    min="0"
                                    max="1"
                                    step="0.01"
                                    value={value}
                                    onChange={e => handleSliderChange(name, parseFloat(e.target.value))}
                                />
                                <span className="coeff-slider__value">{value.toFixed(2)}</span>
                            </div>
                        ))}

                        {/* P-value — §TOUCH-5: finger-scrubbable */}
                        <div className="method-sandbox__pvalue" onWheel={pScrub.onWheel as any}
                            style={{ cursor: 'ns-resize', touchAction: 'none', position: 'relative' }}>
                            <span className="method-sandbox__pvalue-label">p-value {pScrub.scrubbing ? '⟳' : ''}</span>
                            <span className={`method-sandbox__pvalue-num ${pvalClass}`}>
                                {sandbox.pvalue.toFixed(4)}
                            </span>
                            {/* Grounding Pebble — residual overlay */}
                            {showResiduals && residuals && (
                                <div className="grounding-pebble" style={{
                                    position: 'absolute', top: '-120px', left: '50%', transform: 'translateX(-50%)',
                                    background: 'rgba(255,255,255,0.12)', backdropFilter: 'blur(12px)',
                                    borderRadius: '12px', padding: '8px 12px', fontSize: '10px',
                                    color: 'var(--text-primary)', border: '1px solid rgba(255,255,255,0.08)',
                                    zIndex: 10, minWidth: '140px',
                                }}>
                                    <div style={{ fontWeight: 600, marginBottom: 4 }}>Raw Residuals</div>
                                    {residuals.slice(0, 5).map((r, i) => (
                                        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                                            <span>x={r.x.toFixed(2)}</span><span>ε={r.y.toFixed(3)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Assumptions */}
                        {Array.isArray(data.estimators?.[0]?.assumptions) && (
                            <div className="assumptions-list">
                                <div className="assumptions-list__title">Assumptions</div>
                                {data.estimators[0].assumptions.map((a, i) => (
                                    <div key={i} className="assumption-item">
                                        <span className="assumption-item__dot assumption-item__dot--unknown" />
                                        <span>{a.replace(/_/g, ' ')}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* ── § 3. Entity Cloud ──────────────────────── */}
                    <div className="entity-cloud">
                        <div className="entity-cloud__title">Entity Extraction</div>

                        {/* Authors */}
                        {data.citations?.length > 0 && (
                            <div className="entity-cloud__section">
                                <div className="entity-cloud__section-label">Authors ({data.citations.length})</div>
                                <div className="entity-cloud__chips">
                                    {data.citations.slice(0, 20).map((c, i) => (
                                        <span
                                            key={i}
                                            className={`entity-chip entity-chip--author ${c.in_vault ? 'entity-chip--in-vault' : ''}`}
                                            title={c.in_vault ? `In vault: ${c.vault_path}` : 'Not in vault'}
                                        >
                                            {c.author} ({c.year})
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Datasets */}
                        {data.datasets?.length > 0 && (
                            <div className="entity-cloud__section">
                                <div className="entity-cloud__section-label">Datasets ({data.datasets.length})</div>
                                <div className="entity-cloud__chips">
                                    {data.datasets.map((d, i) => (
                                        <span
                                            key={i}
                                            className={`entity-chip entity-chip--dataset ${d.bolt_available ? 'entity-chip--on-bolt' : ''}`}
                                            title={d.bolt_available ? `On Bolt: ${d.bolt_path}` : d.full_name}
                                        >
                                            {d.name}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Estimators */}
                        {data.estimators?.length > 0 && (
                            <div className="entity-cloud__section">
                                <div className="entity-cloud__section-label">Estimators ({data.estimators.length})</div>
                                <div className="entity-cloud__chips">
                                    {data.estimators.map((e, i) => (
                                        <span key={i} className="entity-chip entity-chip--estimator">
                                            {e.estimator_id.toUpperCase()}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* §WIRE: Semantic Drift Section */}
            {driftReport.length > 0 && (
                <div className="forensic-section" style={{ marginTop: 16 }}>
                    <h3 className="section-title" style={{ fontSize: 13, opacity: 0.7 }}>Semantic Drift</h3>
                    <div className="entity-cloud__chips" style={{ gap: 6 }}>
                        {driftReport.map((d, i) => (
                            <span key={i} className={`entity-chip entity-chip--${d.drift_score > 0.5 ? 'estimator' : 'dataset'}`}
                                title={`Direction: ${d.direction}, Score: ${d.drift_score.toFixed(2)}`}>
                                {d.concept} ({d.drift_score > 0.5 ? '⬆' : '↔'} {(d.drift_score * 100).toFixed(0)}%)
                            </span>
                        ))}
                    </div>
                </div>
            )}
            {/* ── §AUTOPILOT #3: Related Papers Sidebar ──────────────── */}
            <div className="forensic-section" style={{ marginTop: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
                    onClick={() => setShowRelated(!showRelated)}>
                    <h3 className="section-title" style={{ fontSize: 13, opacity: 0.7, margin: 0 }}>
                        Related Papers ({relatedPapers.length})
                    </h3>
                    <span style={{ fontSize: 11, opacity: 0.5 }}>{showRelated ? '▼' : '▶'}</span>
                </div>
                {showRelated && relatedPapers.length > 0 && (
                    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {relatedPapers.map((p, i) => (
                            <div key={i} style={{
                                padding: '8px 10px', borderRadius: 8,
                                background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
                                fontSize: 12, lineHeight: 1.4,
                            }}>
                                <div style={{ fontWeight: 600, color: '#e0e0e0' }}>{p.title || 'Untitled'}</div>
                                <div style={{ display: 'flex', gap: 8, marginTop: 4, opacity: 0.6, fontSize: 11 }}>
                                    {p.author && <span>{p.author}</span>}
                                    {p.method && <span className="entity-chip entity-chip--estimator" style={{ fontSize: 10, padding: '1px 6px' }}>{p.method}</span>}
                                    <span style={{ marginLeft: 'auto', color: '#60a5fa' }}>{Math.round(p.relevance * 100)}% match</span>
                                </div>
                                <div style={{ fontSize: 10, opacity: 0.5, marginTop: 2 }}>{p.reason}</div>
                            </div>
                        ))}
                    </div>
                )}
                {showRelated && relatedPapers.length === 0 && (
                    <div style={{ fontSize: 11, opacity: 0.4, marginTop: 6 }}>No related papers found — index more papers to see connections</div>
                )}
            </div>

            {/* ── §AUTOPILOT #6: Session Snapshots ─────────────────── */}
            <div className="forensic-section" style={{ marginTop: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
                    onClick={() => setShowSnapshots(!showSnapshots)}>
                    <h3 className="section-title" style={{ fontSize: 13, opacity: 0.7, margin: 0 }}>
                        Session Snapshots ({snapshotList.length})
                    </h3>
                    <span style={{ fontSize: 11, opacity: 0.5 }}>{showSnapshots ? '▼' : '▶'}</span>
                </div>
                {showSnapshots && (
                    <div style={{ marginTop: 8 }}>
                        <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                            <input
                                type="text" value={snapshotName}
                                onChange={e => setSnapshotName(e.target.value)}
                                placeholder="Snapshot name…"
                                style={{
                                    flex: 1, padding: '4px 8px', borderRadius: 6, fontSize: 11,
                                    background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
                                    color: '#e0e0e0', outline: 'none',
                                }}
                            />
                            <button
                                className="forensic-workbench__upload"
                                style={{ fontSize: 11, padding: '4px 10px' }}
                                disabled={!snapshotName.trim()}
                                onClick={async () => {
                                    try {
                                        await fetch('/api/session/save', {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({ name: snapshotName.trim() }),
                                        })
                                        setSnapshotName('')
                                        // Refresh list
                                        const r = await fetch('/api/session/snapshots')
                                        const d = await r.json()
                                        if (Array.isArray(d?.snapshots)) setSnapshotList(d.snapshots.map((s: any) => ({
                                            id: s.id || s.name, name: s.name, date: s.date || '',
                                        })))
                                    } catch { /* offline */ }
                                }}
                            >Save</button>
                        </div>
                        {snapshotList.map((s, i) => (
                            <div key={i} style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                padding: '4px 8px', fontSize: 11, borderBottom: '1px solid rgba(255,255,255,0.05)',
                            }}>
                                <span style={{ color: '#c0c0c0' }}>{s.name}</span>
                                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                                    <span style={{ opacity: 0.4, fontSize: 10 }}>{s.date}</span>
                                    <button
                                        className="forensic-workbench__upload"
                                        style={{ fontSize: 10, padding: '2px 8px' }}
                                        onClick={async () => {
                                            try {
                                                await fetch('/api/session/load', {
                                                    method: 'POST',
                                                    headers: { 'Content-Type': 'application/json' },
                                                    body: JSON.stringify({ name: s.name }),
                                                })
                                                window.location.reload()
                                            } catch { /* offline */ }
                                        }}
                                    >↩ Load</button>
                                </div>
                            </div>
                        ))}
                        {snapshotList.length === 0 && (
                            <div style={{ fontSize: 11, opacity: 0.4 }}>No snapshots saved yet</div>
                        )}
                    </div>
                )}
            </div>

            {/* ── §4. Methodological Sniper ────────────────────── */}
            <div className="forensic-section" style={{ marginTop: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <h3 className="section-title" style={{ fontSize: 14, margin: 0 }}>Methodological Sniper</h3>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button
                            className="forensic-workbench__upload"
                            onClick={() => handleSniperAudit()}
                            disabled={sniperLoading || !data}
                            style={{ fontSize: 11, padding: '4px 12px' }}
                        >
                            {sniperLoading ? 'Auditing…' : 'Fire Sniper'}
                        </button>
                        <button
                            className="forensic-workbench__upload"
                            onClick={handleSniperDefend}
                            disabled={sniperLoading || !data}
                            style={{ fontSize: 11, padding: '4px 12px', opacity: 0.8 }}
                        >
                            Defend
                        </button>
                    </div>
                </div>

                {/* Drop zone for rival PDFs */}
                <div
                    onDragOver={e => { e.preventDefault(); setDragOver(true) }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={handleDrop}
                    style={{
                        border: `2px dashed ${dragOver ? 'var(--accent-primary, #6366f1)' : 'rgba(255,255,255,0.15)'}`,
                        borderRadius: 10, padding: '16px 20px', textAlign: 'center',
                        background: dragOver ? 'rgba(99,102,241,0.08)' : 'rgba(255,255,255,0.03)',
                        transition: 'all 0.2s ease', marginBottom: 12,
                        cursor: 'pointer', fontSize: 12, opacity: 0.7,
                    }}
                >
                    Drop a rival's PDF here to deconstruct
                </div>

                {/* Stage progress */}
                {sniperStage && (
                    <div style={{
                        fontSize: 11, color: 'var(--accent-primary, #6366f1)',
                        padding: '6px 0', display: 'flex', alignItems: 'center', gap: 6,
                    }}>
                        <span style={{ animation: 'pulse 1.5s infinite' }}>⟳</span> {sniperStage}
                    </div>
                )}

                {/* Tactical Briefing */}
                {sniperResult?.tactical_summary && (
                    <div style={{ marginTop: 8 }}>
                        {/* Overall verdict banner */}
                        <div style={{
                            padding: '8px 14px', borderRadius: 8, marginBottom: 10,
                            fontSize: 12, fontWeight: 600,
                            background: sniperResult.tactical_summary.fails >= 2
                                ? 'rgba(239,68,68,0.15)' : sniperResult.tactical_summary.fails === 1
                                    ? 'rgba(245,158,11,0.15)' : 'rgba(34,197,94,0.15)',
                            color: sniperResult.tactical_summary.fails >= 2
                                ? '#ef4444' : sniperResult.tactical_summary.fails === 1
                                    ? '#f59e0b' : '#22c55e',
                            border: `1px solid ${sniperResult.tactical_summary.fails >= 2
                                ? 'rgba(239,68,68,0.3)' : sniperResult.tactical_summary.fails === 1
                                    ? 'rgba(245,158,11,0.3)' : 'rgba(34,197,94,0.3)'}`,
                        }}>
                            {sniperResult.tactical_summary.overall}
                            <span style={{ float: 'right', fontWeight: 400, fontSize: 10, opacity: 0.7 }}>
                                {sniperResult.elapsed_seconds}s
                            </span>
                        </div>

                        {/* Verdict table */}
                        <table style={{ width: '100%', fontSize: 11, borderCollapse: 'collapse' }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', textAlign: 'left' }}>
                                    <th style={{ padding: '4px 6px', fontWeight: 600 }}>Audit</th>
                                    <th style={{ padding: '4px 6px', fontWeight: 600 }}>Claim</th>
                                    <th style={{ padding: '4px 6px', fontWeight: 600 }}>Finding</th>
                                    <th style={{ padding: '4px 6px', fontWeight: 600 }}>Result</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sniperResult.tactical_summary.verdicts.map((v, i) => (
                                    <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                                        <td style={{ padding: '4px 6px' }}>{v.audit}</td>
                                        <td style={{ padding: '4px 6px', opacity: 0.7 }}>{v.claim}</td>
                                        <td style={{ padding: '4px 6px', opacity: 0.8 }}>{v.finding}</td>
                                        <td style={{ padding: '4px 6px' }}>
                                            <span style={{
                                                display: 'inline-block', padding: '1px 8px', borderRadius: 4,
                                                fontSize: 10, fontWeight: 700,
                                                background: v.result === 'FAIL' ? 'rgba(239,68,68,0.2)' :
                                                    v.result === 'WARNING' ? 'rgba(245,158,11,0.2)' : 'rgba(34,197,94,0.2)',
                                                color: v.result === 'FAIL' ? '#ef4444' :
                                                    v.result === 'WARNING' ? '#f59e0b' : '#22c55e',
                                            }}>
                                                {v.result}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    )
}

export default ForensicWorkbenchPanel
