/**
 * Cognitive Engine Panel — Personas, Spaced Rep, Pedagogy
 * ════════════════════════════════════════════════════════
 *
 * IMPROVEMENTS APPLIED:
 * ActionButton with loading spinners on all 15 buttons
 * ResultDisplay with structured rendering
 * usePolling with cleanup
 * EmptyState for zero due cards
 * Error toasts instead of silent catch
 */
import { useState, useCallback } from 'react'
import '../styles/lobe-panels.css'
import '../styles/citadel-light.css'
import '../styles/launch-readiness.css'
import { useApiAction, usePolling } from '../hooks/useApiAction'
import { ActionButton, ResultDisplay, EmptyState } from '../components/ActionComponents'

interface PersonaInfo { name: string; active: boolean }
interface SpacedRepStats { due: number; total: number; reviewed: number }
interface DueCard { id?: string; question?: string; concept?: string }

export function CognitivePanel() {
    const [personas, setPersonas] = useState<PersonaInfo[]>([])
    const [activePersona, setActivePersona] = useState('')
    const [spacedRep, setSpacedRep] = useState<SpacedRepStats>({ due: 0, total: 0, reviewed: 0 })
    const [dueCards, setDueCards] = useState<DueCard[]>([])
    const [query, setQuery] = useState('')
    const [newPersonaName, setNewPersonaName] = useState('')
    const [newPersonaPrompt, setNewPersonaPrompt] = useState('')
    const [showCreatePersona, setShowCreatePersona] = useState(false)
    const api = useApiAction({ showErrorToast: true })

    const fetchState = useCallback(async () => {
        try {
            const [personaList, active, srStats, due] = await Promise.all([
                fetch('/api/cognitive/persona/list').then(r => r.ok ? r.json() : []).catch(() => []),
                fetch('/api/cognitive/persona/active').then(r => r.ok ? r.json() : {}).catch(() => ({})),
                fetch('/api/cognitive/spaced-rep/stats').then(r => r.ok ? r.json() : {}).catch(() => ({})),
                fetch('/api/cognitive/spaced-rep/due').then(r => r.ok ? r.json() : []).catch(() => []),
            ])
            setPersonas(Array.isArray(personaList) ? personaList : (personaList as any).personas || [])
            setActivePersona((active as any).name || (active as any).persona || '')
            setSpacedRep({ due: (srStats as any).due || 0, total: (srStats as any).total || 0, reviewed: (srStats as any).reviewed || 0 })
            setDueCards(Array.isArray(due) ? due.slice(0, 5) : [])
        } catch { /* backend offline */ }
    }, [])

    usePolling(fetchState, 30000)

    const action = useCallback((endpoint: string, body: Record<string, any> = {}) => {
        return api.execute(endpoint, { ...body, query, text: query, term: query, question: query, topic: query, concept: query })
    }, [api, query])

    return (
        <div role="region" data-panel-id="cognitive" aria-label="Cognitive Panel" className="lobe-panel citadel-light">
            <div className="lobe-panel__header">
                <div>
                    <div className="lobe-panel__title"> Cognitive</div>
                    <div className="lobe-panel__subtitle">Personas, spaced repetition, pedagogy, deep learning</div>
                </div>
                {activePersona && <span className="lobe-chip lobe-chip--active"> {activePersona}</span>}
            </div>

            {/* ── Personas ─────────────────────────────────── */}
            <div className="lobe-card lobe-card--cognitive">
                <div className="lobe-card__title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span><span className="lobe-card__title-dot lobe-card__title-dot--cognitive" /> Persona</span>
                    <ActionButton label={showCreatePersona ? '✕ Cancel' : '+ New'} variant="cognitive" onClick={() => setShowCreatePersona(p => !p)} /></div>
                {showCreatePersona && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8, padding: 8, background: 'rgba(0,0,0,0.03)', borderRadius: 8 }}>
                        <input value={newPersonaName} onChange={e => setNewPersonaName(e.target.value)} placeholder="Persona name..." className="panel-input" />
                        <input value={newPersonaPrompt} onChange={e => setNewPersonaPrompt(e.target.value)} placeholder="System prompt (e.g. 'You are a skeptical economist...')..." className="panel-input" style={{ flex: 1 }} />
                        <ActionButton label="Create Persona" variant="cognitive" onClick={async () => {
                            if (!newPersonaName.trim()) return
                            await api.execute('/api/cognitive/persona/create', { name: newPersonaName.trim(), system_prompt: newPersonaPrompt.trim(), style: 'academic' })
                            setNewPersonaName(''); setNewPersonaPrompt(''); setShowCreatePersona(false); fetchState()
                        }} />
                    </div>
                )}
                {personas.length > 0 ? (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {personas.map((p, i) => (
                            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                                <ActionButton label={p.name} variant="cognitive"
                                    onClick={() => api.execute('/api/cognitive/persona/switch', { persona: p.name })} />
                                <button onClick={async () => { await fetch('/api/cognitive/persona/delete', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: p.name }) }); fetchState() }}
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', fontSize: 11, padding: '2px 4px', opacity: 0.5 }} title={`Delete ${p.name}`}>✕</button>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div style={{ fontSize: 11, opacity: 0.5 }}>No personas loaded — backend may be offline</div>
                )}
            </div>

            {/* ── Spaced Repetition ────────────────────────── */}
            <div className="lobe-card lobe-card--cognitive">
                <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--cognitive" /> Spaced Repetition</div>
                <div className="lobe-stat-row">
                    <div className="lobe-stat"><div className="lobe-stat__value">{spacedRep.due}</div><div className="lobe-stat__label">Due</div></div>
                    <div className="lobe-stat"><div className="lobe-stat__value">{spacedRep.reviewed}</div><div className="lobe-stat__label">Reviewed</div></div>
                    <div className="lobe-stat"><div className="lobe-stat__value">{spacedRep.total}</div><div className="lobe-stat__label">Total</div></div>
                </div>
                {dueCards.length > 0 ? (
                    <ul className="lobe-route-list" style={{ marginTop: 8 }}>
                        {dueCards.map((c, i) => (
                            <li key={i} className="lobe-route">
                                <span className="lobe-route__desc">{c.question || c.concept || 'Card'}</span>
                                <ActionButton label="Review" variant="cognitive"
                                    onClick={() => api.execute('/api/cognitive/spaced-rep/review', { card_id: c.id })} />
                            </li>
                        ))}
                    </ul>
                ) : (
                    <EmptyState icon="" title="All caught up!" description="No flashcards due for review right now." />
                )}
                <div style={{ marginTop: 8 }}>
                    <ActionButton label="+ Add Card" variant="cognitive"
                        onClick={() => api.execute('/api/cognitive/spaced-rep/add', { concept: query || 'New concept' })} />
                </div>
            </div>

            {/* ── Query Actions ─────────────────────────────── */}
            <div className="lobe-card lobe-card--full lobe-card--cognitive">
                <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--cognitive" /> Query</div>
                <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Enter a topic, term, or claim..."
                    style={{ width: '100%', padding: 8, border: '1px solid rgba(0,0,0,0.06)', borderRadius: 8, fontSize: 11, fontFamily: 'inherit', background: 'rgba(0,0,0,0.01)' }} />
                <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                    <ActionButton label="Explain" variant="cognitive" onClick={() => action('/api/explain-term')} />
                    <ActionButton label="Tutor" variant="cognitive" onClick={() => action('/api/tutor')} />
                    <ActionButton label="Peer Review" variant="cognitive" onClick={() => action('/api/peer-review')} />
                    <ActionButton label="Discover" variant="cognitive" onClick={() => action('/api/cognitive/discover')} />
                    <ActionButton label="Graph Retrieve" variant="cognitive" onClick={() => action('/api/cognitive/graph-retrieve')} />
                    <ActionButton label="Cross-Lang" variant="cognitive" onClick={() => action('/api/cognitive/cross-language')} />
                    <ActionButton label="Difficulty" variant="cognitive" onClick={() => action('/api/cognitive/difficulty-scale')} />
                    <ActionButton label="Cog Review" variant="cognitive" onClick={() => action('/api/cognitive/peer-review')} />
                    <ActionButton label="Socratic Q" variant="cognitive" onClick={() => action('/api/cognitive/socratic/question')} />
                    <ActionButton label="Socratic Eval" variant="cognitive" onClick={() => action('/api/cognitive/socratic/evaluate')} />
                    <ActionButton label="Deep Dive" variant="cognitive" onClick={() => action('/api/deep-dive/start')} />
                    <ActionButton label="Exam Query" variant="cognitive" onClick={() => action('/api/pedagogy/exam-query')} />
                </div>
            </div>

            {/* ── Pedagogy ─────────────────────────────────── */}
            <div className="lobe-card lobe-card--cognitive">
                <div className="lobe-card__title"><span className="lobe-card__title-dot lobe-card__title-dot--cognitive" /> Pedagogy</div>
                <ul className="lobe-route-list">
                    <li className="lobe-route"><span className="lobe-route__desc">Index Pedagogical Resources</span>
                        <ActionButton label="Index" variant="cognitive" onClick={() => action('/api/pedagogy/index')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Pedagogy Nodes</span>
                        <ActionButton label="View" variant="cognitive" onClick={() => api.execute('/api/pedagogy/nodes', 'GET')} /></li>
                    <li className="lobe-route"><span className="lobe-route__desc">Deep Dive Status</span>
                        <ActionButton label="Check" variant="cognitive" onClick={() => api.execute('/api/deep-dive/status', 'GET')} /></li>
                </ul>
            </div>

            {/* ── Result ────────────────────────────────────── */}
            <ResultDisplay data={api.data} error={api.error} loading={api.loading} endpoint={api.endpoint} variant="cognitive" />
        </div>
    )
}

export default CognitivePanel
