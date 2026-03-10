/**
 * Socratic Chamber — Adversarial Roundtable Dashboard
 * ════════════════════════════════════════════════════
 * Transforms socratic_navigator.py + spatial_audio.py into a visual roundtable.
 *
 * 1. Sage Avatars — pulsing waveforms for each persona
 * 2. Adversarial Sliders — adjust rigor from Supportive to Blind Reviewer
 * 3. Needle Feed — live transcript of stress-testing
 */

import { useEffect, useState, useCallback, useRef } from 'react'
import '../styles/socratic-chamber.css'
import '../styles/citadel-light.css'
import { usePanelTracker, useExport } from '../hooks/usePanelImprovements'
import { useDragDrop } from '../hooks/useTouchGestures'
import { useHapticFeedback } from '../hooks/useGestureEngine'

/* ─── Types ────────────────────────────────────────────────────── */

interface Sage {
    id: string
    name: string
    field: string
    color: string
    speaking: boolean
    weight?: number // §TOUCH-6: priority weight 0-1 (1 = center = highest)
}

interface NeedleEntry {
    id: string
    sage: string
    text: string
    type: 'challenge' | 'defense' | 'probe'
    timestamp?: number
    highlight?: string // portion of argument being stress-tested
}

interface RigorSettings {
    adversarial_level: number // 0–100
    evidence_threshold: number // 0–100
    methodology_rigor: number // 0–100
}

interface ChamberState {
    sages: Sage[]
    needle_feed: NeedleEntry[]
    active_challenge?: {
        id: string
        claim: string
        status: string
    }
    rigor: RigorSettings
}

/* ─── Constants ────────────────────────────────────────────────── */

const POLL_INTERVAL = 15000

const DEFAULT_SAGES: Sage[] = [
    { id: 'mettler', name: 'Mettler', field: 'Local Governance & Nonprofits', color: '#00e5ff', speaking: false },
    { id: 'aldrich', name: 'Aldrich', field: 'Political Institutions', color: '#b388ff', speaking: false },
    { id: 'kim', name: 'Kim', field: 'Causal Inference & Methods', color: '#ffab40', speaking: false },
]

const RIGOR_LABELS: Record<string, { label: string; levels: string[] }> = {
    adversarial_level: {
        label: 'Adversarial',
        levels: ['Supportive', 'Fair', 'Challenging', 'Critical', 'Blind Reviewer'],
    },
    evidence_threshold: {
        label: 'Evidence Bar',
        levels: ['Suggestive', 'Plausible', 'Strong', 'Definitive', 'Court-Ready'],
    },
    methodology_rigor: {
        label: 'Method Rigor',
        levels: ['Exploratory', 'Observational', 'Quasi-Causal', 'Experimental', 'Gold Standard'],
    },
}

/* ─── Helpers ──────────────────────────────────────────────────── */

function rigorLabel(key: string, value: number): string {
    const config = RIGOR_LABELS[key]
    if (!config) return `${value}%`
    const idx = Math.min(Math.floor(value / 20), config.levels.length - 1)
    return config.levels[idx]
}

/* ═══════════════════════════════════════════════════════════════════
 Component
 ═══════════════════════════════════════════════════════════════════ */

export function SocraticChamberPanel() {
    usePanelTracker('Socratic')
    const { exportJSON, exportCSV } = useExport()
    const [sages, setSages] = useState<Sage[]>(DEFAULT_SAGES)
    const [feed, setFeed] = useState<NeedleEntry[]>([])
    const [rigor, setRigor] = useState<RigorSettings>({
        adversarial_level: 50,
        evidence_threshold: 50,
        methodology_rigor: 50,
    })
    const [claimInput, setClaimInput] = useState('')
    const [submitting, setSubmitting] = useState(false)
    const [loading, setLoading] = useState(true)
    const feedRef = useRef<HTMLDivElement>(null)
    const haptic = useHapticFeedback()

    // §TOUCH-6: Sage dragging for weight control
    const [sageWeights, setSageWeights] = useState<Record<string, number>>(
        Object.fromEntries(DEFAULT_SAGES.map(s => [s.id, 0.5]))
    )
    const [draggingSage, setDraggingSage] = useState<string | null>(null)

    const handleSageDrag = useCallback((sageId: string, dx: number, dy: number) => {
        // Map drag distance into a 0-1 weight (closer to center = higher weight)
        const distance = Math.sqrt(dx * dx + dy * dy)
        const maxDist = 120 // pixels
        const weight = Math.max(0, Math.min(1, 1 - distance / maxDist))

        // Haptic detent at tier boundaries
        const tier = weight > 0.66 ? 3 : weight > 0.33 ? 2 : 1
        const prevWeight = sageWeights[sageId] ?? 0.5
        const prevTier = prevWeight > 0.66 ? 3 : prevWeight > 0.33 ? 2 : 1
        if (tier !== prevTier) haptic.trigger('medium')

        setSageWeights(prev => ({ ...prev, [sageId]: weight }))
        setDraggingSage(null)

        // Send updated weights to backend
        fetch('/api/socratic/rigor', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sage_weights: { ...sageWeights, [sageId]: weight } }),
        }).catch(() => { /* offline */ })
    }, [sageWeights, haptic])

    const sageDragHandlers = Object.fromEntries(
        sages.map(s => [s.id, useDragDrop((dx, dy) => handleSageDrag(s.id, dx, dy))])
    )

    /* ── Fetch chamber state ─────────────────────────────────── */
    const fetchState = useCallback(async () => {
        try {
            const res = await fetch('/api/socratic/chamber-state')
            if (!res.ok) return
            const state: ChamberState = await res.json()
            if (state.sages?.length) setSages(state.sages)
            if (state.needle_feed?.length) setFeed(state.needle_feed)
            if (state.rigor) setRigor(state.rigor)
        } catch {
            // graceful offline
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        fetchState()
        const id = setInterval(fetchState, POLL_INTERVAL)
        return () => clearInterval(id)
    }, [fetchState])

    // Auto-scroll feed
    useEffect(() => {
        if (feedRef.current) {
            feedRef.current.scrollTop = feedRef.current.scrollHeight
        }
    }, [feed])

    /* ── Submit claim ────────────────────────────────────────── */
    const submitClaim = async () => {
        if (!claimInput.trim() || submitting) return
        setSubmitting(true)
        try {
            const res = await fetch('/api/socratic/committee', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ claim: claimInput }),
            })
            if (res.ok) {
                const data = await res.json()
                // Add the committee responses to the feed
                if (data.reviews) {
                    const newEntries: NeedleEntry[] = data.reviews.map((r: any, i: number) => ({
                        id: `${Date.now()}-${i}`,
                        sage: r.sage || r.persona || 'Committee',
                        text: r.response || r.critique || r.text || '',
                        type: i % 2 === 0 ? 'challenge' : 'probe',
                    }))
                    setFeed(prev => [...prev, ...newEntries])
                }
                setClaimInput('')
            }
        } catch {
            // Error handling
        } finally {
            setSubmitting(false)
            setTimeout(fetchState, 500)
        }
    }

    /* ── Update rigor ────────────────────────────────────────── */
    const updateRigor = async (key: keyof RigorSettings, value: number) => {
        setRigor(prev => ({ ...prev, [key]: value }))
        try {
            await fetch('/api/socratic/rigor', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ [key]: value }),
            })
        } catch {
            // optimistic UI
        }
    }

    /* ── Socratic Question (cognitive/socratic/question) ──── */
    const askSocraticQuestion = async (topic: string) => {
        try {
            const res = await fetch('/api/cognitive/socratic/question', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ topic, rigor }),
            })
            if (res.ok) {
                const data = await res.json()
                setFeed(prev => [...prev, {
                    id: `sq-${Date.now()}`, sage: 'Socrates', text: data.question || data.text || '',
                    type: 'probe', highlight: data.key_concept,
                }])
            }
        } catch { /* offline */ }
    }

    /* ── Evaluate argument (cognitive/socratic/evaluate) ──── */
    const evaluateArgument = async (claim: string) => {
        try {
            const res = await fetch('/api/cognitive/socratic/evaluate', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ claim, rigor }),
            })
            if (res.ok) {
                const data = await res.json()
                setFeed(prev => [...prev, {
                    id: `eval-${Date.now()}`, sage: data.evaluator || 'Committee',
                    text: data.evaluation || data.verdict || '', type: 'defense',
                }])
            }
        } catch { /* offline */ }
    }

    /* ── Process deepening (socratic/process) ───────────── */
    const socraticProcess = async (text: string) => {
        try {
            const res = await fetch('/api/socratic/process', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text, depth: rigor.methodology_rigor }),
            })
            if (res.ok) {
                const data = await res.json()
                if (data.steps) {
                    const entries: NeedleEntry[] = data.steps.map((s: any, i: number) => ({
                        id: `proc-${Date.now()}-${i}`, sage: s.sage || 'Process',
                        text: s.text || s.question || '', type: 'probe' as const,
                    }))
                    setFeed(prev => [...prev, ...entries])
                }
            }
        } catch { /* offline */ }
    }

    /* ── Resolve contradiction (socratic/resolve) ────────── */
    const [contradictions, setContradictions] = useState<{ claimA: string; claimB: string; resolution?: string }[]>([])
    const resolveContradiction = async (claimA: string, claimB: string) => {
        try {
            const res = await fetch('/api/socratic/resolve', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ claim_a: claimA, claim_b: claimB }),
            })
            if (res.ok) {
                const data = await res.json()
                setContradictions(prev => [...prev, { claimA, claimB, resolution: data.resolution }])
                setFeed(prev => [...prev, {
                    id: `resolve-${Date.now()}`, sage: 'Arbiter',
                    text: data.resolution || 'Resolution pending...', type: 'defense',
                }])
            }
        } catch { /* offline */ }
    }

    /* ── Sandbox (socratic/sandbox) ──────────────────────── */
    const [sandboxResult, setSandboxResult] = useState<string | null>(null)
    const runSandbox = async (hypothesis: string) => {
        try {
            const res = await fetch('/api/socratic/sandbox', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hypothesis, settings: rigor }),
            })
            if (res.ok) {
                const data = await res.json()
                setSandboxResult(data.result || data.output || null)
                setFeed(prev => [...prev, {
                    id: `sandbox-${Date.now()}`, sage: 'Sandbox',
                    text: data.result || 'Sandbox complete', type: 'probe',
                }])
            }
        } catch { /* offline */ }
    }

    return (
        <div role="region" data-panel-id="socratic" aria-label="Socratic Chamber" className="socratic-chamber citadel-light bio-state--idle">
            {/* ── Header ──────────────────────────────────────────── */}
            <div className="socratic-chamber__header">
                <div className="socratic-chamber__title">
                    <span className="socratic-chamber__title-icon"></span>
                    Socratic Chamber
                </div>
                <span className="socratic-chamber__subtitle">
                    {loading ? 'connecting…' : `${sages.filter(s => s.speaking).length} sage(s) active`}
                </span>
            </div>

            {/* ── Grid ────────────────────────────────────────────── */}
            <div className="socratic-chamber__grid">

                {/* 1. Sage Avatars */}
                <div className="socratic-card socratic-chamber__grid--wide">
                    <div className="socratic-card__title"> The Sages</div>
                    <div className="sage-grid">
                        {sages.map(sage => {
                            const weight = sageWeights[sage.id] ?? 0.5
                            const tierLabel = weight > 0.66 ? 'Lead' : weight > 0.33 ? 'Active' : 'Observer'
                            const scale = 0.8 + weight * 0.4
                            const dragH = sageDragHandlers[sage.id]
                            return (
                                <div
                                    key={sage.id}
                                    className={`sage-avatar ${sage.speaking ? 'sage-avatar--speaking' : ''} ${draggingSage === sage.id ? 'sage-avatar--dragging' : ''}`}
                                    style={{
                                        transform: dragH?.drag.isDragging
                                            ? `translate(${dragH.drag.dx}px, ${dragH.drag.dy}px) scale(1.1)`
                                            : `scale(${scale})`,
                                        transition: dragH?.drag.isDragging ? 'none' : 'transform 0.3s ease',
                                        touchAction: 'none',
                                        cursor: 'grab',
                                    }}
                                    onPointerDown={(e) => { setDraggingSage(sage.id); dragH?.onPointerDown(e, sage.id) }}
                                    onPointerMove={dragH?.onPointerMove}
                                    onPointerUp={dragH?.onPointerUp}
                                >
                                    <div className="sage-avatar__waveform">
                                        {[0.4, 0.7, 1, 0.6, 0.3].map((h, i) => (
                                            <div
                                                key={i}
                                                className="sage-avatar__wave-bar"
                                                style={{
                                                    height: sage.speaking ? `${h * 24}px` : '4px',
                                                    background: sage.speaking ? sage.color : undefined,
                                                }}
                                            />
                                        ))}
                                    </div>
                                    <div className="sage-avatar__name" style={{ color: sage.speaking ? sage.color : undefined }}>
                                        {sage.name}
                                    </div>
                                    <div className="sage-avatar__field">{sage.field}</div>
                                    <div style={{ fontSize: 9, opacity: 0.6, marginTop: 2 }}>
                                        {tierLabel} · {(weight * 100).toFixed(0)}%
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>

                {/* 2. Adversarial Sliders */}
                <div className="socratic-card">
                    <div className="socratic-card__title"> Rigor Controls</div>
                    <div className="rigor-sliders">
                        {(Object.keys(RIGOR_LABELS) as (keyof RigorSettings)[]).map(key => (
                            <div key={key} className="rigor-slider">
                                <span className="rigor-slider__label">{RIGOR_LABELS[key].label}</span>
                                <input
                                    type="range"
                                    min="0"
                                    max="100"
                                    step="1"
                                    className="rigor-slider__input"
                                    value={rigor[key]}
                                    onChange={e => updateRigor(key, parseInt(e.target.value, 10))}
                                />
                                <span className="rigor-slider__value">{rigorLabel(key, rigor[key])}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Challenge Input */}
                <div className="socratic-card">
                    <div className="socratic-card__title"> Submit a Claim</div>
                    <div className="socratic-input">
                        <input
                            className="socratic-input__field"
                            placeholder="e.g. 'Charities substitute for state welfare'"
                            value={claimInput}
                            onChange={e => setClaimInput(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && submitClaim()}
                        />
                        <button
                            className="socratic-input__btn"
                            onClick={submitClaim}
                            disabled={!claimInput.trim() || submitting}
                        >
                            {submitting ? '...' : ' Challenge'}
                        </button>
                    </div>
                    <div className="socratic-input__extras">
                        <button className="socratic-input__extra-btn" onClick={() => askSocraticQuestion(claimInput || 'democratic responsiveness')}
                            disabled={submitting} title="Generate a Socratic question"> Probe</button>
                        <button className="socratic-input__extra-btn" onClick={() => evaluateArgument(claimInput)}
                            disabled={!claimInput.trim() || submitting} title="Evaluate argument strength"> Evaluate</button>
                        <button className="socratic-input__extra-btn" onClick={() => socraticProcess(claimInput)}
                            disabled={!claimInput.trim() || submitting} title="Deep Socratic processing"> Deepen</button>
                        <button className="socratic-input__extra-btn" onClick={() => runSandbox(claimInput)}
                            disabled={!claimInput.trim() || submitting} title="Test in sandbox"> Sandbox</button>
                    </div>
                </div>

                {/* Contradiction Resolution */}
                {contradictions.length > 0 && (
                    <div className="socratic-card">
                        <div className="socratic-card__title"> Resolved Contradictions</div>
                        {contradictions.map((c, i) => (
                            <div key={i} className="needle-entry needle-entry--defense" style={{ marginBottom: 8 }}>
                                <span className="needle-entry__sage" style={{ color: '#ff6b6b' }}>Conflict:</span>
                                <span className="needle-entry__text" style={{ fontSize: 11 }}>
                                    "{c.claimA}" vs "{c.claimB}" → {c.resolution || 'Pending...'}
                                </span>
                            </div>
                        ))}
                    </div>
                )}

                {/* Sandbox Results */}
                {sandboxResult && (
                    <div className="socratic-card">
                        <div className="socratic-card__title"> Sandbox Output</div>
                        <div className="needle-entry needle-entry--probe">
                            <span className="needle-entry__text">{sandboxResult}</span>
                        </div>
                    </div>
                )}

                {/* 3. Needle Feed */}
                <div className="socratic-card socratic-chamber__grid--wide">
                    <div className="socratic-card__title"> Needle Feed — Live Transcript</div>
                    {feed.length > 0 ? (
                        <div className="needle-feed" ref={feedRef}>
                            {feed.map(entry => (
                                <div key={entry.id} className={`needle-entry needle-entry--${entry.type}`}>
                                    <span className="needle-entry__sage" style={{ color: sageColor(entry.sage, sages) }}>
                                        {entry.sage}:
                                    </span>
                                    <span className="needle-entry__text">
                                        {entry.highlight ? (
                                            <>
                                                {entry.text.split(entry.highlight)[0]}
                                                <span className="needle-entry__highlight">{entry.highlight}</span>
                                                {entry.text.split(entry.highlight).slice(1).join(entry.highlight)}
                                            </>
                                        ) : entry.text}
                                    </span>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="needle-feed__empty">
                            The chamber is quiet. Submit a claim above to convene the Sages.
                        </div>
                    )}
                </div>

            </div>
        </div>
    )
}

/* ─── Helpers ──────────────────────────────────────────────────── */

function sageColor(sageName: string, sages: Sage[]): string {
    const found = sages.find(s => s.name.toLowerCase() === sageName.toLowerCase() || s.id === sageName.toLowerCase())
    return found?.color || '#b388ff'
}

export default SocraticChamberPanel
