import { useState, useEffect, useRef, useCallback } from 'react'
import { useEdithStore } from '../store'
import { usePanelTracker } from '../hooks/usePanelImprovements'

interface MissionStep {
    name: string
    agent: string
    icon: string
    endpoint: string
    status: string
    description: string
    duration_ms: number | null
    error: string | null
    has_result: boolean
}

interface MissionInfo {
    id: string
    template: string
    question: string
    status: string
    progress_pct: number
    current_step: number
    total_steps: number
    steps: MissionStep[]
    duration_s: number | null
}

interface Template {
    id: string
    name: string
    description: string
    icon: string
    agents: string[]
    estimated_time: string
}

const AGENT_COLORS: Record<string, string> = {
    scout: '#3b82f6',
    architect: '#8b5cf6',
    tank: '#ef4444',
    spy: '#f59e0b',
    visionary: '#06b6d4',
    brain: '#a855f7',
    finisher: '#10b981',
    guardian: '#ec4899',
    teacher: '#14b8a6',
}

// Map mission step agents to the tab they should navigate to
const AGENT_TAB_MAP: Record<string, string> = {
    scout: 'library',      // Scout fetches papers → Library
    brain: 'forensic',     // Brain deconstructs → Forensic Workbench
    tank: 'forensic',      // Tank (Stata) → Forensic Workbench
    visionary: 'map',      // Visionary (Geo) → Map
    guardian: 'socratic',  // Guardian (Socratic) → Socratic Chamber
    finisher: 'notes',     // Finisher (Export) → Notes
    teacher: 'socratic',   // Teacher → Socratic Chamber
}

export default function MissionMapPanel() {
    usePanelTracker('MissionMap')
    const { addToast, backendConnected, setActiveTab } = useEdithStore()
    const [templates, setTemplates] = useState<Template[]>([])
    const [missions, setMissions] = useState<MissionInfo[]>([])
    const [activeMission, setActiveMission] = useState<MissionInfo | null>(null)
    const [liveEvents, setLiveEvents] = useState<{ type: string; message: string; icon?: string }[]>([])
    const [question, setQuestion] = useState('')
    const [selectedTemplate, setSelectedTemplate] = useState('')
    const [isRunning, setIsRunning] = useState(false)
    const [metrics, setMetrics] = useState<{ total_routes: number; total_calls: number; busiest: { path: string; calls: number }[] } | null>(null)
    const eventSourceRef = useRef<EventSource | null>(null)
    const [showCreateTemplate, setShowCreateTemplate] = useState(false)
    const [newTplName, setNewTplName] = useState('')
    const [newTplDesc, setNewTplDesc] = useState('')
    const [newTplSteps, setNewTplSteps] = useState('')

    const loadTemplates = useCallback(() => {
        fetch('/api/missions/templates')
            .then(r => r.json())
            .then(d => {
                const nextTemplates: Template[] = Array.isArray(d?.templates) ? d.templates : []
                setTemplates(nextTemplates)
                // Keep current selection if still valid; otherwise prefer lit_review for free-form prompts.
                setSelectedTemplate(prev => {
                    if (prev && nextTemplates.some(t => t.id === prev)) return prev
                    return nextTemplates.find(t => t.id === 'lit_review')?.id || nextTemplates[0]?.id || ''
                })
            })
            .catch(() => { })
    }, [])

    const refreshTemplates = useCallback(() => {
        loadTemplates()
    }, [loadTemplates])

    // Load templates + missions + metrics
    useEffect(() => {
        loadTemplates()
        fetch('/api/missions/list').then(r => r.json()).then(d => setMissions(d.missions || [])).catch(() => { })
        fetch('/api/metrics/routes').then(r => r.json()).then(d => setMetrics(d)).catch(() => { })
    }, [loadTemplates])

    const launchMission = useCallback(async () => {
        const questionText = question.trim()
        if (!selectedTemplate || !questionText) {
            addToast('error', 'Select a mission template and enter your research question')
            return
        }

        setIsRunning(true)
        setLiveEvents([])

        try {
            // Create the mission
            const createResp = await fetch('/api/missions/create', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ template: selectedTemplate, question: questionText }),
            })
            const create = await createResp.json()
            if (create.error) {
                addToast('error', create.error)
                setIsRunning(false)
                return
            }

            const missionId = create.mission.id
            setActiveMission(create.mission)

            // Start SSE stream
            const es = new EventSource(`/api/missions/run/${missionId}`)
            eventSourceRef.current = es

            es.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data)
                    setLiveEvents(prev => [...prev, { type: data.type, message: data.message || '', icon: data.icon }])

                    // Update active mission status
                    if (data.type === 'mission_done' || data.type === 'mission_failed' || data.type === 'cancelled') {
                        setIsRunning(false)
                        es.close()
                        // Refresh mission status
                        fetch(`/api/missions/status/${missionId}`).then(r => r.json()).then(d => setActiveMission(d)).catch(() => { })
                        fetch('/api/missions/list').then(r => r.json()).then(d => setMissions(d.missions || [])).catch(() => { })
                    }

                    // §GAP3: Auto-navigate to relevant panel when a step completes
                    if (data.type === 'step_done' && data.agent) {
                        const targetTab = AGENT_TAB_MAP[data.agent]
                        if (targetTab) {
                            setActiveTab(targetTab as any)
                        }
                    }

                    // Update step progress
                    if (data.data?.progress_pct !== undefined) {
                        setActiveMission(prev => prev ? { ...prev, progress_pct: data.data.progress_pct } : prev)
                    }
                } catch { /* ignore parse errors */ }
            }

            es.onerror = () => {
                setIsRunning(false)
                es.close()
                addToast('error', 'Mission stream disconnected. Please retry Deploy.')
            }
        } catch (err) {
            addToast('error', 'Failed to launch mission')
            setIsRunning(false)
        }
    }, [selectedTemplate, question, addToast, setActiveTab])

    const cancelMission = useCallback(() => {
        if (activeMission) {
            fetch(`/api/missions/cancel/${activeMission.id}`, { method: 'POST' }).catch(() => { })
            eventSourceRef.current?.close()
            setIsRunning(false)
        }
    }, [activeMission])

    return (
        <div role="region" aria-label="Mission Map" style={{ padding: 24, maxWidth: 900, margin: '0 auto' }}>
            {/* Header */}
            <div style={{ marginBottom: 24 }}>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M12 8v4l2 2" /></svg>
                    Mission Control
                    <span style={{
                        fontSize: 11, fontWeight: 500, padding: '2px 8px', borderRadius: 4,
                        background: 'rgba(99,102,241,0.15)', color: '#818cf8',
                    }}>{isRunning ? 'ACTIVE' : 'STANDBY'}</span>
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 13, opacity: 0.6 }}>
                    Coordinated research workflows — one prompt, all Avengers deploy
                </p>
                {metrics && (
                    <div style={{ display: 'flex', gap: 16, marginTop: 8, fontSize: 11, opacity: 0.5 }}>
                        <span>{metrics.total_routes} endpoints</span>
                        <span>·</span>
                        <span>{metrics.total_calls} total calls</span>
                        <span>·</span>
                        <span>16 connectors</span>
                        <span>·</span>
                        <span>100% wired</span>
                    </div>
                )}
            </div>

            {/* Mission Launcher */}
            <div style={{
                background: 'linear-gradient(135deg, rgba(99,102,241,0.08), rgba(168,85,247,0.08))',
                borderRadius: 12,
                border: '1px solid rgba(99,102,241,0.2)',
                padding: 20,
                marginBottom: 24,
            }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12, opacity: 0.8 }}>LAUNCH MISSION</div>

                {/* Template Selection */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8, marginBottom: 12 }}>
                    {templates.map(t => (
                        <div key={t.id} style={{ position: 'relative' }}>
                            <button
                                onClick={() => setSelectedTemplate(t.id)}
                                disabled={isRunning}
                                style={{
                                    width: '100%', padding: '10px 12px', borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                                    border: selectedTemplate === t.id ? '2px solid #6366f1' : '1px solid rgba(255,255,255,0.1)',
                                    background: selectedTemplate === t.id ? 'rgba(99,102,241,0.15)' : 'rgba(255,255,255,0.03)',
                                    color: 'var(--text-primary)',
                                    transition: 'all 0.15s ease',
                                }}
                            >
                                <div style={{ fontSize: 16, marginBottom: 4 }}>{t.icon} {t.name}</div>
                                <div style={{ fontSize: 11, opacity: 0.5, lineHeight: 1.3 }}>{t.description}</div>
                                <div style={{ fontSize: 10, opacity: 0.4, marginTop: 4 }}>{t.estimated_time}</div>
                            </button>
                            {(t as any).custom && <button onClick={async (e) => {
                                e.stopPropagation()
                                await fetch(`/api/missions/templates/delete/${t.id}`, { method: 'DELETE' })
                                refreshTemplates()
                            }} style={{ position: 'absolute', top: 4, right: 4, background: 'none', border: 'none', cursor: 'pointer', color: '#f87171', fontSize: 12, padding: '2px 4px' }} title="Delete template">✕</button>}
                        </div>
                    ))}
                </div>

                {/* Create Custom Template */}
                <div style={{ marginBottom: 12 }}>
                    <button onClick={() => setShowCreateTemplate(p => !p)} style={{
                        padding: '6px 12px', borderRadius: 6, fontSize: 11, cursor: 'pointer',
                        background: 'rgba(99,102,241,0.1)', color: '#818cf8', border: '1px solid rgba(99,102,241,0.2)',
                    }}>{showCreateTemplate ? '✕ Cancel' : '+ Custom Template'}</button>
                    {showCreateTemplate && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8, padding: 12, background: 'rgba(0,0,0,0.15)', borderRadius: 8 }}>
                            <input value={newTplName} onChange={e => setNewTplName(e.target.value)} placeholder="Template name..."
                                style={{ padding: 8, borderRadius: 6, fontSize: 12, background: 'rgba(0,0,0,0.2)', color: 'var(--text-primary)', border: '1px solid rgba(255,255,255,0.1)' }} />
                            <input value={newTplDesc} onChange={e => setNewTplDesc(e.target.value)} placeholder="Description..."
                                style={{ padding: 8, borderRadius: 6, fontSize: 12, background: 'rgba(0,0,0,0.2)', color: 'var(--text-primary)', border: '1px solid rgba(255,255,255,0.1)' }} />
                            <input value={newTplSteps} onChange={e => setNewTplSteps(e.target.value)} placeholder="Steps (comma-separated, e.g. 'Search, Analyze, Summarize')..."
                                style={{ padding: 8, borderRadius: 6, fontSize: 12, background: 'rgba(0,0,0,0.2)', color: 'var(--text-primary)', border: '1px solid rgba(255,255,255,0.1)' }} />
                            <button onClick={async () => {
                                if (!newTplName.trim()) return
                                await fetch('/api/missions/templates/create', {
                                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ name: newTplName.trim(), description: newTplDesc.trim(), steps: newTplSteps.split(',').map(s => s.trim()).filter(Boolean) }),
                                })
                                setNewTplName(''); setNewTplDesc(''); setNewTplSteps(''); setShowCreateTemplate(false); refreshTemplates()
                            }} style={{
                                padding: '8px 16px', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                                background: 'linear-gradient(135deg, #6366f1, #a855f7)', color: 'white', border: 'none',
                            }}>Create Template</button>
                        </div>
                    )}
                </div>

                {/* Question Input */}
                <div style={{ display: 'flex', gap: 8 }}>
                    <input
                        value={question}
                        onChange={e => setQuestion(e.target.value)}
                        placeholder="What's your research question? e.g. 'Impact of 2025 SNAP reform on Lubbock food banks'"
                        disabled={isRunning}
                        onKeyDown={e => e.key === 'Enter' && launchMission()}
                        style={{
                            flex: 1, padding: '10px 14px', borderRadius: 8, fontSize: 13,
                            background: 'rgba(0,0,0,0.3)', color: 'var(--text-primary)',
                            border: '1px solid rgba(255,255,255,0.1)', outline: 'none',
                        }}
                    />
                    {isRunning ? (
                        <button onClick={cancelMission} style={{
                            padding: '10px 20px', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
                            background: 'rgba(239,68,68,0.2)', color: '#f87171',
                            border: '1px solid rgba(239,68,68,0.3)',
                        }}>Abort</button>
                    ) : (
                        <button onClick={launchMission} disabled={!selectedTemplate || !question.trim() || !backendConnected} style={{
                            padding: '10px 20px', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
                            background: 'linear-gradient(135deg, #6366f1, #a855f7)', color: 'white',
                            border: 'none', opacity: (!selectedTemplate || !question.trim() || !backendConnected) ? 0.4 : 1,
                        }}>Deploy</button>
                    )}
                </div>
            </div>

            {/* Live Mission Map */}
            {(isRunning || liveEvents.length > 0) && activeMission && (
                <div style={{
                    background: 'rgba(0,0,0,0.2)', borderRadius: 12,
                    border: '1px solid rgba(255,255,255,0.08)', padding: 20, marginBottom: 24,
                }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                        <div>
                            <div style={{ fontSize: 14, fontWeight: 600 }}>{activeMission.question}</div>
                            <div style={{ fontSize: 11, opacity: 0.5 }}>{activeMission.template} · {activeMission.id}</div>
                        </div>
                        <div style={{ fontSize: 24, fontWeight: 700, color: '#6366f1' }}>
                            {Math.round(activeMission.progress_pct)}%
                        </div>
                    </div>

                    {/* Progress Bar */}
                    <div style={{
                        height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.08)',
                        marginBottom: 16, overflow: 'hidden',
                    }}>
                        <div style={{
                            height: '100%', borderRadius: 2,
                            background: 'linear-gradient(90deg, #6366f1, #a855f7)',
                            width: `${activeMission.progress_pct}%`,
                            transition: 'width 0.5s ease',
                        }} />
                    </div>

                    {/* Step Icons — The Avenger Formation */}
                    {activeMission.steps && (
                        <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
                            {activeMission.steps.map((step, i) => (
                                <div key={i} title={`${step.name}: ${step.description}`} style={{
                                    width: 44, height: 44, borderRadius: 8,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontSize: 18,
                                    background: step.status === 'done' ? `${AGENT_COLORS[step.agent] || '#6366f1'}22`
                                        : step.status === 'running' ? `${AGENT_COLORS[step.agent] || '#6366f1'}44`
                                            : 'rgba(255,255,255,0.03)',
                                    border: `1px solid ${step.status === 'running' ? (AGENT_COLORS[step.agent] || '#6366f1')
                                        : step.status === 'done' ? (AGENT_COLORS[step.agent] || '#6366f1') + '44'
                                            : 'rgba(255,255,255,0.08)'}`,
                                    animation: step.status === 'running' ? 'pulse 1.5s ease-in-out infinite' : 'none',
                                    opacity: step.status === 'pending' ? 0.3 : 1,
                                    transition: 'all 0.3s ease',
                                }}>
                                    {step.status === 'done' ? '●' : step.status === 'failed' ? '✕' : step.status === 'skipped' ? '—' : step.icon}
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Live Event Log */}
                    <div style={{
                        maxHeight: 200, overflowY: 'auto', fontSize: 12, lineHeight: 1.6,
                        fontFamily: 'monospace', opacity: 0.7,
                    }}>
                        {liveEvents.map((evt, i) => (
                            <div key={i} style={{
                                color: evt.type === 'step_done' ? '#3fb950'
                                    : evt.type === 'step_failed' ? '#f85149'
                                        : evt.type === 'sanity_check' ? '#d29922'
                                            : evt.type === 'mission_done' ? '#58a6ff'
                                                : 'inherit',
                            }}>
                                {evt.message}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Mission History */}
            {missions.length > 0 && (
                <div>
                    <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Mission History
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {missions.slice(0, 10).map(m => (
                            <div key={m.id} style={{
                                padding: '10px 14px', borderRadius: 8,
                                background: 'rgba(255,255,255,0.03)',
                                border: '1px solid rgba(255,255,255,0.06)',
                                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                cursor: 'pointer',
                            }} onClick={() => {
                                fetch(`/api/missions/status/${m.id}`).then(r => r.json()).then(d => setActiveMission(d)).catch(() => { })
                            }}>
                                <div>
                                    <div style={{ fontSize: 13, fontWeight: 500 }}>{m.question}</div>
                                    <div style={{ fontSize: 11, opacity: 0.4 }}>{m.template} · {m.total_steps} steps · {m.duration_s ? `${m.duration_s}s` : '—'}</div>
                                </div>
                                <span style={{
                                    fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 4,
                                    background: m.status === 'done' ? 'rgba(63,185,80,0.15)' : m.status === 'failed' ? 'rgba(248,81,73,0.15)' : 'rgba(255,255,255,0.08)',
                                    color: m.status === 'done' ? '#3fb950' : m.status === 'failed' ? '#f85149' : '#8b949e',
                                }}>{m.status.toUpperCase()}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}
