/**
 * Causal Lab Panel — Counterfactual Reasoning & Simulation
 * ═════════════════════════════════════════════════════════
 * Routes: /api/causal/*, /api/sim/*, /api/simulation/*
 * Backend: causal_raytracing.py, game_theory.py, simulation modules
 */
import { useEffect, useState, useCallback, useRef } from 'react'
import '../styles/lobe-panels.css'
import '../styles/citadel-light.css'
import '../styles/launch-readiness.css'
import { usePanelTracker, useExport } from '../hooks/usePanelImprovements'
import { useApiAction, usePolling } from '../hooks/useApiAction'
import { ActionButton, ResultDisplay } from '../components/ActionComponents'
import { useLongPress } from '../hooks/useTouchGestures'
import { useHapticFeedback } from '../hooks/useGestureEngine'

interface CausalState {
    graph: any | null
    simStatus: string
    lastExtract: any[]
    forecast: any | null
    games: any[]
    alerts: string[]
}

export function CausalLabPanel() {
    usePanelTracker('CausalLab')
    const { exportJSON } = useExport()
    const [state, setState] = useState<CausalState>({
        graph: null, simStatus: 'idle', lastExtract: [], forecast: null, games: [], alerts: []
    })
    const [claim, setClaim] = useState('')
    const [result, setResult] = useState<string | null>(null)

    // §LAUNCH: Result caching — skip expensive re-computations
    const [resultCache, setResultCache] = useState<Record<string, string>>({})
    const [mcProgress, setMcProgress] = useState<number | null>(null)

    const cachedFetch = useCallback(async (endpoint: string, body: any, label: string) => {
        const key = `${endpoint}:${JSON.stringify(body)}`
        if (resultCache[key]) { setResult(resultCache[key]); return }
        setResult(`${label}...`)
        setMcProgress(0)
        const progressIv = setInterval(() => setMcProgress(prev => Math.min((prev || 0) + Math.random() * 15, 95)), 400)
        try {
            const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
            const data = await res.json()
            const json = JSON.stringify(data, null, 2)
            setResult(json)
            setResultCache(prev => ({ ...prev, [key]: json }))
        } catch { setResult(`${label} unavailable`) }
        clearInterval(progressIv)
        setMcProgress(null)
    }, [resultCache])

    const [loading, setLoading] = useState(false)

    const fetchState = useCallback(async () => {
        try {
            const [graphRes, simRes] = await Promise.all([
                fetch('/api/causal/graph').then(r => r.ok ? r.json() : null).catch(() => null),
                fetch('/api/sim/status').then(r => r.ok ? r.json() : null).catch(() => null),
            ])
            setState(prev => ({
                ...prev,
                graph: graphRes,
                simStatus: simRes?.status || 'idle',
            }))
        } catch { /* offline */ }
    }, [])

    usePolling(fetchState, 10000)

    const runExtract = useCallback(async () => {
        if (!claim.trim()) return
        setResult('Extracting...')
        try {
            const res = await fetch('/api/causal/extract', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: claim }),
            })
            const data = await res.json()
            setResult(JSON.stringify(data, null, 2))
        } catch { setResult('Extract unavailable') }
    }, [claim])

    const runCounterfactual = useCallback(async () => {
        if (!claim.trim()) return
        setResult('Simulating counterfactual...')
        try {
            const res = await fetch('/api/causal/counterfactual', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ claim }),
            })
            const data = await res.json()
            setResult(JSON.stringify(data, null, 2))
        } catch { setResult('Counterfactual unavailable') }
    }, [claim])

    const runStressTest = useCallback(async () => {
        setResult('Running causal stress test...')
        try {
            const res = await fetch('/api/causal/stress-test', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ claim }),
            })
            const data = await res.json()
            setResult(JSON.stringify(data, null, 2))
        } catch { setResult('Stress test unavailable') }
    }, [claim])

    const runForecast = useCallback(async () => {
        setResult('Generating forecast...')
        try {
            const res = await fetch('/api/causal/forecast', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query: claim }),
            })
            const data = await res.json()
            setResult(JSON.stringify(data, null, 2))
        } catch { setResult('Forecast unavailable') }
    }, [claim])

    const runSCM = useCallback(async (model: string) => {
        setResult(`Running SCM: ${model}...`)
        try {
            const res = await fetch(`/api/causal/scm/${model}`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({}),
            })
            const data = await res.json()
            setResult(JSON.stringify(data, null, 2))
        } catch { setResult(`SCM ${model} unavailable`) }
    }, [])

    const runSimulation = useCallback(async (type: string) => {
        setResult(`Running ${type}...`)
        try {
            const endpoint = type === 'shock' ? '/api/simulation/shock' :
                type === 'synth' ? '/api/sim/synth-control' :
                    type === 'placebo' ? '/api/sim/placebo-test' :
                        `/api/sim/${type}`
            const res = await fetch(endpoint, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query: claim }),
            })
            const data = await res.json()
            setResult(JSON.stringify(data, null, 2))
        } catch { setResult(`${type} unavailable`) }
    }, [claim])

    const runGameTheory = useCallback(async (action: string) => {
        setResult(`Game theory: ${action}...`)
        try {
            const res = await fetch(`/api/sim/game/${action}`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ scenario: claim }),
            })
            const data = await res.json()
            setResult(JSON.stringify(data, null, 2))
        } catch { setResult(`Game ${action} unavailable`) }
    }, [claim])

    /* ── Simulation Deck API integrations ───────────────── */
    const [simDistribution, setSimDistribution] = useState<Record<string, any> | null>(null)
    const [placeboResult, setPlaceboResult] = useState<Record<string, any> | null>(null)
    const [synthControlResult, setSynthControlResult] = useState<Record<string, any> | null>(null)
    const [shockResult, setShockResult] = useState<Record<string, any> | null>(null)
    const [ghostVars, setGhostVars] = useState<string[]>([])

    const fetchDistribution = async (variable: string) => {
        try {
            const res = await fetch(`/api/sim/distribution?variable=${encodeURIComponent(variable)}`)
            if (res.ok) setSimDistribution(await res.json())
        } catch { /* offline */ }
    }

    const runPlaceboTest = async (model: string, variable: string) => {
        try {
            const res = await fetch('/api/sim/placebo-test', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ model, variable }),
            })
            if (res.ok) setPlaceboResult(await res.json())
        } catch { /* offline */ }
    }

    const runSynthControl = async (treated: string, donors: string[]) => {
        try {
            const res = await fetch('/api/sim/synth-control', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ treated_unit: treated, donor_pool: donors }),
            })
            if (res.ok) setSynthControlResult(await res.json())
        } catch { /* offline */ }
    }

    const runShockSim = async (variable: string, magnitude: number) => {
        try {
            const res = await fetch('/api/simulation/shock', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ variable, magnitude }),
            })
            if (res.ok) setShockResult(await res.json())
        } catch { /* offline */ }
    }

    const detectGhostVariables = async (model: string) => {
        try {
            const res = await fetch('/api/monitor/ghost-variables', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ model }),
            })
            if (res.ok) setGhostVars((await res.json()).ghost_variables || [])
        } catch { /* offline */ }
    }

    const runCausalProof = async (hypothesis: string) => {
        try {
            const res = await fetch('/api/connectome/causal-proof', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hypothesis }),
            })
            if (res.ok) return await res.json()
        } catch { /* offline */ }
        return null
    }


    // §TOUCH-3: DAG edge drawing state
    const [dagDrawing, setDagDrawing] = useState<{ from: string; toX: number; toY: number } | null>(null)
    const [dagEdges, setDagEdges] = useState<{ from: string; to: string }[]>([])
    const dagCanvasRef = useRef<HTMLDivElement>(null)
    const haptic = useHapticFeedback()

    const handleDagNodeDown = useCallback((nodeId: string, e: React.PointerEvent) => {
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId)
        setDagDrawing({ from: nodeId, toX: e.clientX, toY: e.clientY })
        haptic.trigger('light')
    }, [haptic])

    const handleDagMove = useCallback((e: React.PointerEvent) => {
        if (!dagDrawing) return
        setDagDrawing(prev => prev ? { ...prev, toX: e.clientX, toY: e.clientY } : null)
    }, [dagDrawing])

    const handleDagNodeUp = useCallback(async (targetId: string) => {
        if (!dagDrawing || dagDrawing.from === targetId) { setDagDrawing(null); return }
        const edge = { from: dagDrawing.from, to: targetId }
        setDagEdges(prev => [...prev, edge])
        haptic.trigger('medium')
        setDagDrawing(null)
        // Submit edge via causal-proof endpoint
        try {
            await fetch('/api/connectome/causal-proof', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hypothesis: `${edge.from} → ${edge.to}` }),
            })
        } catch { /* offline */ }
    }, [dagDrawing, haptic])

    // §TOUCH-4: Long-press shock perturbation
    const [shockingNode, setShockingNode] = useState<string | null>(null)
    const [shockMag, setShockMag] = useState(0.5)

    const shockLongPress = useLongPress((e) => {
        // Activated on any node — the node ID is stored on the clicked target
        const nodeId = (e.target as HTMLElement).closest('[data-node-id]')?.getAttribute('data-node-id')
        if (nodeId) {
            setShockingNode(nodeId)
            haptic.trigger('heavy')
        }
    }, 500)

    const applyShock = useCallback(async () => {
        if (!shockingNode) return
        await runShockSim(shockingNode, shockMag)
        haptic.trigger('medium')
        setShockingNode(null)
        setShockMag(0.5)
    }, [shockingNode, shockMag, haptic])

    // Sample DAG variables for rendering
    const dagVariables = ['welfare', 'church_density', 'voting', 'income', 'population']

    return (
        <div role="region" data-panel-id="causal" aria-label="CausalLab Panel" className="lobe-panel citadel-light"
            onPointerMove={handleDagMove}>
            <div className="lobe-panel__header">
                <div>
                    <div className="lobe-panel__title"> Causal Lab</div>
                    <div className="lobe-panel__subtitle">Counterfactual reasoning, simulation, game theory</div>
                </div>
                <span className="lobe-chip lobe-chip--info">Sim: {state.simStatus}</span>
            </div>

            {/* §TOUCH-3: DAG Variable Nodes — draw edges between them */}
            <div className="lobe-card lobe-card--full lobe-card--causal">
                <div className="lobe-card__title">
                    <span className="lobe-card__title-dot lobe-card__title-dot--causal" />
                    DAG Canvas — Touch to Draw Edges
                </div>
                <div ref={dagCanvasRef} style={{
                    display: 'flex', gap: 16, flexWrap: 'wrap', padding: 12,
                    position: 'relative', touchAction: 'none', minHeight: 80,
                }}>
                    {dagVariables.map(v => (
                        <div
                            key={v}
                            data-node-id={v}
                            style={{
                                padding: '8px 14px', borderRadius: 8, fontSize: 11, fontWeight: 600,
                                background: shockingNode === v ? 'rgba(239,68,68,0.2)' : 'rgba(99,102,241,0.1)',
                                border: `1.5px solid ${shockingNode === v ? '#ef4444' : '#6366f1'}`,
                                cursor: 'grab', userSelect: 'none', touchAction: 'none',
                            }}
                            onPointerDown={(e) => { handleDagNodeDown(v, e); shockLongPress.onPointerDown(e) }}
                            onPointerUp={() => { handleDagNodeUp(v); (shockLongPress as any).onPointerUp?.() }}
                            onPointerLeave={shockLongPress.onPointerLeave as any}
                        >
                            {v.replace(/_/g, ' ')}
                        </div>
                    ))}
                    {dagDrawing && (
                        <div style={{ position: 'absolute', top: 4, right: 8, fontSize: 10, opacity: 0.6 }}>
                            Drawing: {dagDrawing.from} → ...
                        </div>
                    )}
                </div>
                {dagEdges.length > 0 && (
                    <div style={{ padding: '4px 12px', fontSize: 10, opacity: 0.7 }}>
                        Edges: {dagEdges.map(e => `${e.from}→${e.to}`).join(', ')}
                    </div>
                )}
            </div>

            {/* §CRUD: Manual Graph Editing */}
            <div className="lobe-card lobe-card--full lobe-card--causal">
                <div className="lobe-card__title">
                    <span className="lobe-card__title-dot lobe-card__title-dot--causal" />
                    Manual Graph Editing
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                    <input id="causal-new-node" placeholder="New node label..." className="panel-input" style={{ flex: 1 }} />
                    <button className="lobe-action lobe-action--causal" onClick={async () => {
                        const input = document.getElementById('causal-new-node') as HTMLInputElement
                        if (!input?.value.trim()) return
                        await fetch('/api/oracle/graph/add-node', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ label: input.value.trim(), type: 'variable' }) })
                        input.value = ''; fetchState()
                    }}>+ Add Node</button>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                    <input id="causal-edge-from" placeholder="From node..." className="panel-input" style={{ flex: 1 }} />
                    <input id="causal-edge-to" placeholder="To node..." className="panel-input" style={{ flex: 1 }} />
                    <button className="lobe-action lobe-action--causal" onClick={async () => {
                        const from = (document.getElementById('causal-edge-from') as HTMLInputElement)?.value.trim()
                        const to = (document.getElementById('causal-edge-to') as HTMLInputElement)?.value.trim()
                        if (!from || !to) return
                        await fetch('/api/oracle/graph/add-edge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from_node: from, to_node: to, label: 'causes' }) })
                            ; (document.getElementById('causal-edge-from') as HTMLInputElement).value = ''
                            ; (document.getElementById('causal-edge-to') as HTMLInputElement).value = ''
                        fetchState()
                    }}>+ Add Edge</button>
                </div>
                {state.graph && (state.graph as any).nodes && (
                    <div style={{ fontSize: 10, opacity: 0.7 }}>
                        <strong>Nodes:</strong> {((state.graph as any).nodes || []).map((n: any, i: number) => (
                            <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, marginRight: 6 }}>
                                {n.label || n.id || n}
                                <button onClick={async () => {
                                    await fetch('/api/oracle/graph/remove-node', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ label: n.label || n.id || n }) })
                                    fetchState()
                                }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#f87171', fontSize: 9, padding: 0 }}>✕</button>
                            </span>
                        ))}
                    </div>
                )}
            </div>

            {/* §TOUCH-4: Shock Perturbation Controls */}
            {shockingNode && (
                <div className="lobe-card lobe-card--full lobe-card--causal" style={{ borderColor: '#ef4444' }}>
                    <div className="lobe-card__title">Shock: {shockingNode.replace(/_/g, ' ')}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0' }}>
                        <span style={{ fontSize: 10, opacity: 0.6 }}>Magnitude:</span>
                        <input type="range" min="0" max="1" step="0.05" value={shockMag}
                            onChange={e => setShockMag(parseFloat(e.target.value))}
                            style={{ flex: 1 }} />
                        <span style={{ fontSize: 11, fontWeight: 600, minWidth: 40 }}>{(shockMag * 100).toFixed(0)}%</span>
                        <button className="lobe-action lobe-action--causal" onClick={applyShock}>Apply Shock</button>
                        <button className="lobe-action" onClick={() => setShockingNode(null)}>Cancel</button>
                    </div>
                </div>
            )}

            {/* ── Input ──────────────────────────────────────── */}
            <div className="lobe-card lobe-card--full lobe-card--causal">
                <div className="lobe-card__title">
                    <span className="lobe-card__title-dot lobe-card__title-dot--causal" />
                    Claim / Query Input
                </div>
                <textarea
                    value={claim}
                    onChange={e => setClaim(e.target.value)}
                    placeholder="Enter a causal claim, e.g.: 'Church density reduces state welfare provision in Texas counties'"
                    style={{ width: '100%', minHeight: 48, border: '1px solid rgba(0,0,0,0.06)', borderRadius: 8, padding: 8, fontSize: 11, fontFamily: 'inherit', background: 'rgba(0,0,0,0.01)', resize: 'vertical' }}
                />
                <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                    <button className="lobe-action lobe-action--causal" onClick={runExtract} aria-label="Extract causal relationships">Extract</button>
                    <button className="lobe-action lobe-action--causal" onClick={runCounterfactual} aria-label="Run counterfactual simulation">Counterfactual</button>
                    <button className="lobe-action lobe-action--causal" onClick={runStressTest} aria-label="Run causal stress test">Stress Test</button>
                    <button className="lobe-action lobe-action--causal" onClick={runForecast} aria-label="Generate causal forecast">Forecast</button>
                </div>
            </div>

            {/* ── SCM Models ──────────────────────────────────── */}
            <div className="lobe-card lobe-card--causal">
                <div className="lobe-card__title">
                    <span className="lobe-card__title-dot lobe-card__title-dot--causal" />
                    Structural Causal Models
                </div>
                <ul className="lobe-route-list">
                    <li className="lobe-route">
                        <span className="lobe-route__desc">Welfare-Voting Model</span>
                        <ActionButton label="Run" variant="causal" onClick={() => runSCM('welfare-voting')} />
                    </li>
                    <li className="lobe-route">
                        <span className="lobe-route__desc">Criminal Governance Model</span>
                        <ActionButton label="Run" variant="causal" onClick={() => runSCM('criminal-governance')} />
                    </li>
                </ul>
            </div>

            {/* ── Simulations ────────────────────────────────── */}
            <div className="lobe-card lobe-card--causal">
                <div className="lobe-card__title">
                    <span className="lobe-card__title-dot lobe-card__title-dot--causal" />
                    Simulations & Game Theory
                </div>
                <ul className="lobe-route-list">
                    <li className="lobe-route">
                        <span className="lobe-route__desc">Synthetic Control</span>
                        <ActionButton label="Run" variant="causal" onClick={() => runSimulation('synth')} />
                    </li>
                    <li className="lobe-route">
                        <span className="lobe-route__desc">Placebo Test</span>
                        <ActionButton label="Run" variant="causal" onClick={() => runSimulation('placebo')} />
                    </li>
                    <li className="lobe-route">
                        <span className="lobe-route__desc">Distribution Sim</span>
                        <ActionButton label="Run" variant="causal" onClick={() => runSimulation('distribution')} />
                    </li>
                    <li className="lobe-route">
                        <span className="lobe-route__desc">Shock Simulation</span>
                        <ActionButton label="Run" variant="causal" onClick={() => runSimulation('shock')} />
                    </li>
                    <li className="lobe-route">
                        <span className="lobe-route__desc">Game: Auto-Design</span>
                        <ActionButton label="Run" variant="causal" onClick={() => runGameTheory('auto-design')} />
                    </li>
                    <li className="lobe-route">
                        <span className="lobe-route__desc">Game: Define</span>
                        <ActionButton label="Run" variant="causal" onClick={() => runGameTheory('define')} />
                    </li>
                    <li className="lobe-route">
                        <span className="lobe-route__desc">Game: Solve</span>
                        <ActionButton label="Run" variant="causal" onClick={() => runGameTheory('solve')} />
                    </li>
                </ul>
            </div>

            {/* ── Result Output ──────────────────────────────── */}
            {result && (
                <div className="lobe-card lobe-card--full lobe-card--causal">
                    <div className="lobe-card__title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span><span className="lobe-card__title-dot lobe-card__title-dot--causal" /> Result</span>
                        <span style={{ display: 'flex', gap: 4 }}>
                            <button className="lobe-action lobe-action--causal" style={{ fontSize: 10, padding: '2px 8px' }} onClick={() => exportJSON(JSON.parse(result || '{}'), 'causal-result')} aria-label="Export result as JSON">⬇ Export</button>
                            <button className="lobe-action" style={{ fontSize: 10, padding: '2px 8px' }} onClick={() => setResult(null)} aria-label="Clear result"> Clear</button>
                        </span>
                    </div>
                    <div className="lobe-log"><pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{result}</pre></div>
                </div>
            )}
        </div>
    )
}

export default CausalLabPanel
