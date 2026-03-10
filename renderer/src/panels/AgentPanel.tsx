import React, { useState, useCallback, useEffect, useRef } from 'react'
import '../styles/agent-panel.css'

interface TaskStep {
    step: string
    label: string
    status: 'pending' | 'running' | 'done' | 'error'
    elapsed_s?: number
    result_keys?: string[]
    error?: string
    self_corrected?: boolean
    retries?: number
}

interface TaskRun {
    id: string
    goal: string
    intent?: string
    method?: string
    confidence?: number
    steps: TaskStep[]
    status: 'planning' | 'running' | 'done' | 'error'
    total_elapsed_s?: number
    timestamp: number
    resultData?: Record<string, unknown>
}

interface QueuedTask {
    id: string
    task: string
    status: 'queued' | 'running' | 'done' | 'error'
    queued_at: string
    result?: Record<string, unknown>
}

interface DebateEntry {
    role: string
    round: number
    argument: string
}

type TopicItem =
    | [string, number]
    | string
    | { topic?: string; name?: string; label?: string; count?: number }

interface SessionMemory {
    recent_queries: Array<{ query: string; intent?: string; timestamp?: string }>
    top_topics: TopicItem[]
    preferred_methods: Array<string | [string, number] | { method?: string; name?: string; count?: number }>
    tool_usage: Array<[string, number] | { tool?: string; name?: string; count?: number }>
    context_summary: string
}

let runIdCounter = 0

function topicLabel(entry: TopicItem): string {
    if (Array.isArray(entry)) return String(entry[0] || '').trim()
    if (typeof entry === 'string') return entry.trim()
    if (entry && typeof entry === 'object') {
        return String(entry.topic || entry.name || entry.label || '').trim()
    }
    return ''
}

export function AgentPanel() {
    const [goal, setGoal] = useState('')
    const [currentRun, setCurrentRun] = useState<TaskRun | null>(null)
    const [history, setHistory] = useState<TaskRun[]>([])
    const [queue, setQueue] = useState<QueuedTask[]>([])
    const [briefing, setBriefing] = useState<Record<string, unknown> | null>(null)
    const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({})
    const [memory, setMemory] = useState<SessionMemory | null>(null)
    const [debateResult, setDebateResult] = useState<{
        claim: string; debate: DebateEntry[]; synthesis: string
    } | null>(null)
    const [debating, setDebating] = useState(false)
    const abortRef = useRef<AbortController | null>(null)

    // Fetch session memory, queue status, and briefing on mount
    useEffect(() => {
        fetch('/api/agent/memory').then(r => r.ok ? r.json() : null)
            .then(d => {
                if (!d || d.error) return
                setMemory({
                    recent_queries: Array.isArray(d.recent_queries) ? d.recent_queries : [],
                    top_topics: Array.isArray(d.top_topics) ? d.top_topics : [],
                    preferred_methods: Array.isArray(d.preferred_methods) ? d.preferred_methods : [],
                    tool_usage: Array.isArray(d.tool_usage) ? d.tool_usage : [],
                    context_summary: typeof d.context_summary === 'string' ? d.context_summary : '',
                })
            }).catch(() => { })
        fetch('/api/agent/queue/status').then(r => r.ok ? r.json() : null)
            .then(d => { if (Array.isArray(d?.tasks)) setQueue(d.tasks) }).catch(() => { })
        fetch('/api/agent/briefing').then(r => r.ok ? r.json() : null)
            .then(d => { if (d?.sections?.length) setBriefing(d) }).catch(() => { })
    }, [])

    const executeGoal = useCallback(async () => {
        const text = goal.trim()
        if (!text || currentRun?.status === 'running') return

        const runId = `run-${++runIdCounter}`
        const run: TaskRun = {
            id: runId, goal: text, steps: [], status: 'planning', timestamp: Date.now(),
        }
        setCurrentRun(run)
        setGoal('')

        const controller = new AbortController()
        abortRef.current = controller

        try {
            const resp = await fetch('/api/intent/stream', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({ query: text }),
            })

            if (!resp.ok || !resp.body) {
                // Fallback to non-streaming
                const fallback = await fetch('/api/intent/run', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ query: text }),
                })
                const data = await fallback.json()
                const finalRun: TaskRun = {
                    ...run,
                    intent: data.intent?.intent,
                    method: data.intent?.method,
                    confidence: data.intent?.confidence,
                    steps: (data.results || []).map((r: Record<string, unknown>) => ({
                        step: r.step as string,
                        label: (r.label || r.step) as string,
                        status: r.error ? 'error' : 'done',
                        elapsed_s: r.elapsed_s as number,
                        result_keys: r.result_keys as string[],
                        error: r.error as string,
                        self_corrected: r.self_corrected as boolean,
                        retries: r.retries as number,
                    })),
                    status: 'done',
                    total_elapsed_s: data.total_elapsed_s,
                    resultData: data.final_context,
                }
                setCurrentRun(finalRun)
                setHistory(prev => [finalRun, ...prev].slice(0, 10))
                return
            }

            // Stream SSE events
            const reader = resp.body.getReader()
            const decoder = new TextDecoder()
            let buffer = ''

            while (true) {
                const { done, value } = await reader.read()
                if (done) break

                buffer += decoder.decode(value, { stream: true })
                const lines = buffer.split('\n')
                buffer = lines.pop() || ''

                let currentEvent = ''
                for (const line of lines) {
                    if (line.startsWith('event: ')) {
                        currentEvent = line.slice(7).trim()
                    } else if (line.startsWith('data: ') && currentEvent) {
                        try {
                            const data = JSON.parse(line.slice(6))
                            if (currentEvent === 'intent') {
                                setCurrentRun(prev => prev ? {
                                    ...prev,
                                    intent: data.intent,
                                    method: data.method,
                                    confidence: data.confidence,
                                    status: 'running',
                                    steps: (data.pipeline || []).map((s: string) => ({
                                        step: s, label: s, status: 'pending' as const,
                                    })),
                                } : prev)
                            } else if (currentEvent === 'step_start') {
                                setCurrentRun(prev => {
                                    if (!prev) return prev
                                    const steps = prev.steps.map(s =>
                                        s.step === data.step ? { ...s, status: 'running' as const } : s
                                    )
                                    return { ...prev, steps }
                                })
                            } else if (currentEvent === 'step_done') {
                                setCurrentRun(prev => {
                                    if (!prev) return prev
                                    const steps = prev.steps.map(s =>
                                        s.step === data.step ? {
                                            ...s,
                                            status: (data.error ? 'error' : 'done') as 'error' | 'done',
                                            elapsed_s: data.elapsed_s,
                                            result_keys: data.result_keys,
                                            error: data.error,
                                            self_corrected: data.self_corrected,
                                            retries: data.retries,
                                        } : s
                                    )
                                    return { ...prev, steps }
                                })
                            } else if (currentEvent === 'done') {
                                setCurrentRun(prev => {
                                    if (!prev) return prev
                                    const finalRun = {
                                        ...prev,
                                        status: 'done' as const,
                                        total_elapsed_s: data.total_elapsed_s,
                                    }
                                    setHistory(h => [finalRun, ...h].slice(0, 10))
                                    return finalRun
                                })
                            }
                        } catch { /* parse error */ }
                        currentEvent = ''
                    }
                }
            }
        } catch (err) {
            if (err instanceof DOMException && err.name === 'AbortError') return
            setCurrentRun(prev => prev ? { ...prev, status: 'error' } : prev)
        } finally {
            abortRef.current = null
        }
    }, [goal, currentRun])

    const queueBackground = useCallback(async () => {
        const text = goal.trim()
        if (!text) return
        try {
            const resp = await fetch('/api/agent/queue', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ task: text, background: true }),
            })
            const data = await resp.json()
            if (data.id) {
                setQueue(prev => [{ id: data.id, task: text, status: 'queued', queued_at: new Date().toISOString() }, ...prev])
                setGoal('')
            }
        } catch { /* offline */ }
    }, [goal])

    const startDebate = useCallback(async () => {
        const text = goal.trim()
        if (!text) return
        setDebating(true)
        setDebateResult(null)
        try {
            const resp = await fetch('/api/agent/debate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ claim: text, rounds: 2 }),
            })
            const data = await resp.json()
            if (data.debate) {
                setDebateResult({ claim: data.claim, debate: data.debate, synthesis: data.synthesis })
                setGoal('')
            }
        } catch { /* offline */ }
        setDebating(false)
    }, [goal])

    const exportResults = useCallback(async (fmt: 'json' | 'word') => {
        if (!currentRun?.resultData) return
        try {
            const resp = await fetch('/api/agent/export', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    data: currentRun.resultData,
                    title: `Agent Report - ${currentRun.goal.slice(0, 50)}`,
                    format: fmt,
                }),
            })
            const blob = await resp.blob()
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = `edith-report.${fmt === 'word' ? 'docx' : 'json'}`
            a.click()
            URL.revokeObjectURL(url)
        } catch { /* offline */ }
    }, [currentRun])

    const stopRun = useCallback(() => {
        abortRef.current?.abort()
        setCurrentRun(prev => prev ? { ...prev, status: 'error' } : prev)
    }, [])

    const stepIcon = (step: TaskStep) => {
        if (step.self_corrected) return '⟳'
        switch (step.status) {
            case 'done': return '✓'
            case 'running': return '◉'
            case 'error': return '✗'
            default: return '○'
        }
    }

    return (
        <div className="agent-panel">
            {/* Header */}
            <div className="agent-header">
                <div className="agent-header__title">
                    <span className="agent-header__icon">A</span>
                    Agent
                </div>
                <div className="agent-header__subtitle">
                    Tell Winnie what you want — she'll figure out the rest
                </div>
            </div>

            {/* Session Memory */}
            {memory && memory.top_topics?.length > 0 && (
                <div className="agent-memory">
                    <div className="agent-memory__label">Recent research:</div>
                    <div className="agent-memory__topics">
                        {memory.top_topics.slice(0, 4).map((entry, i) => {
                            const topic = topicLabel(entry)
                            if (!topic) return null
                            return (
                                <button
                                    key={`${topic}-${i}`}
                                    className="agent-memory__chip"
                                    onClick={() => setGoal(topic)}
                                >
                                    {topic}
                                </button>
                            )
                        })}
                    </div>
                    {memory.recent_queries?.length > 0 && (
                        <div className="agent-memory__last">
                            Last: <em>{memory.recent_queries[memory.recent_queries.length - 1]?.query?.slice(0, 60) || '—'}</em>
                        </div>
                    )}
                </div>
            )}

            {/* Goal Input */}
            <div className="agent-input-area">
                <textarea
                    className="agent-input"
                    value={goal}
                    onChange={e => setGoal(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); executeGoal() } }}
                    placeholder="e.g. 'Find papers about democratic backsliding and build a causal graph'"
                    rows={2}
                />
                <div className="agent-input-actions">
                    <button
                        className="agent-btn agent-btn--primary"
                        onClick={executeGoal}
                        disabled={!goal.trim() || currentRun?.status === 'running'}
                    >
                        {currentRun?.status === 'running' ? 'Running…' : '▶ Execute'}
                    </button>
                    <button
                        className="agent-btn agent-btn--secondary"
                        onClick={startDebate}
                        disabled={!goal.trim() || debating}
                        title="Have two AI personas debate this claim"
                    >
                        {debating ? 'Debating...' : 'Debate'}
                    </button>
                    <button
                        className="agent-btn agent-btn--secondary"
                        onClick={queueBackground}
                        disabled={!goal.trim()}
                        title="Queue for background processing"
                    >
                        Later
                    </button>
                    {currentRun?.status === 'running' && (
                        <button className="agent-btn agent-btn--danger" onClick={stopRun}>
                            ■ Stop
                        </button>
                    )}
                </div>
            </div>

            {/* Current Task */}
            {currentRun && (
                <div className="agent-task">
                    <div className="agent-task__header">
                        <span className="agent-task__goal">{currentRun.goal}</span>
                        {currentRun.intent && (
                            <span className="agent-task__intent">
                                {currentRun.intent}
                                {currentRun.method === 'function_calling' && <span className="agent-badge">FC</span>}
                                {currentRun.confidence !== undefined && (
                                    <span className="agent-confidence">{Math.round(currentRun.confidence * 100)}%</span>
                                )}
                            </span>
                        )}
                    </div>

                    {/* Step Checklist */}
                    <div className="agent-steps">
                        {currentRun.steps.map((step, i) => (
                            <div
                                key={i}
                                className={`agent-step agent-step--${step.status} ${step.self_corrected ? 'agent-step--healed' : ''}`}
                                onClick={() => setExpandedSteps(prev => ({ ...prev, [step.step]: !prev[step.step] }))}
                            >
                                <span className="agent-step__icon">{stepIcon(step)}</span>
                                <span className="agent-step__label">
                                    {step.label || step.step}
                                    {step.self_corrected && (
                                        <span className="agent-badge agent-badge--heal">healed</span>
                                    )}
                                </span>
                                {step.elapsed_s !== undefined && (
                                    <span className="agent-step__time">{step.elapsed_s}s</span>
                                )}
                                {step.status === 'running' && <span className="agent-step__spinner" />}
                                {expandedSteps[step.step] && step.result_keys && (
                                    <div className="agent-step__detail">
                                        Keys: {step.result_keys.join(', ')}
                                        {step.retries ? ` · ${step.retries} retries` : ''}
                                    </div>
                                )}
                                {step.error && (
                                    <div className="agent-step__error">{step.error}</div>
                                )}
                            </div>
                        ))}
                    </div>

                    {/* Completion + Export */}
                    {currentRun.status === 'done' && (
                        <div className="agent-task__footer">
                            <span>Completed in {currentRun.total_elapsed_s}s</span>
                            <div className="agent-task__export">
                                <button className="agent-btn agent-btn--sm" onClick={() => exportResults('json')}>
                                    Export JSON
                                </button>
                                <button className="agent-btn agent-btn--sm" onClick={() => exportResults('word')}>
                                    Export Word
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Debate Result */}
            {debateResult && (
                <div className="agent-section">
                    <div className="agent-section__title">Debate: {debateResult.claim}</div>
                    <div className="agent-debate">
                        {debateResult.debate.map((entry, i) => (
                            <div key={i} className={`agent-debate__entry agent-debate__entry--${entry.role}`}>
                                <div className="agent-debate__role">
                                    {entry.role === 'advocate' ? 'Advocate' : 'Critic'} · Round {entry.round}
                                </div>
                                <div className="agent-debate__text">{entry.argument}</div>
                            </div>
                        ))}
                        <div className="agent-debate__synthesis">
                            <div className="agent-debate__role">Synthesis</div>
                            <div className="agent-debate__text">{debateResult.synthesis}</div>
                        </div>
                    </div>
                </div>
            )}

            {/* Queue Status */}
            {queue.length > 0 && (
                <div className="agent-section">
                    <div className="agent-section__title">Background Queue</div>
                    {queue.map(t => (
                        <div key={t.id} className={`agent-queue-item agent-queue-item--${t.status}`}>
                            <span className="agent-queue-item__status">{t.status}</span>
                            <span className="agent-queue-item__task">{t.task}</span>
                        </div>
                    ))}
                </div>
            )}

            {/* Briefing */}
            {briefing && (
                <div className="agent-section">
                    <div className="agent-section__title">Morning Briefing</div>
                    <div className="agent-briefing">
                        {(briefing.sections as Array<{ title: string; content: string }>)?.map((s, i) => (
                            <div key={i} className="agent-briefing__section">
                                <div className="agent-briefing__title">{s.title}</div>
                                <div className="agent-briefing__content">{s.content}</div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* History */}
            {history.length > 0 && (
                <div className="agent-section">
                    <div className="agent-section__title">Recent Runs</div>
                    {history.map(run => (
                        <div key={run.id} className="agent-history-item">
                            <span className="agent-history-item__goal">{run.goal}</span>
                            <span className="agent-history-item__meta">
                                {run.steps.filter(s => s.status === 'done').length}/{run.steps.length} steps
                                {run.total_elapsed_s !== undefined && ` · ${run.total_elapsed_s}s`}
                            </span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
