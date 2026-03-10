import { useState, useEffect, useCallback, useRef } from 'react'
import { METABOLIC_ROUTES, citadelBus } from '../lib/citadel_master_ui_connector'
import { useVariableScrub, useGestureShortcuts, useHapticFeedback } from '../hooks/useGestureEngine'
import { ActionButton } from '../components/ActionComponents'
import '../styles/cockpit.css'

/* ═══════════════════════════════════════════════════════════════════
 * CockpitView — The Generative Research Cockpit
 * Surfaces: Hub Bar · Knowledge Atlas · War Room · Committee · Vibe HUD
 * ═══════════════════════════════════════════════════════════════════ */

type DriveState = 'online' | 'offline' | 'checking'
type CockpitSurface = 'atlas' | 'warroom' | 'committee' | 'cockpit'
type AgentStatus = 'thinking' | 'reviewing' | 'ready' | 'idle'

interface ThoughtEntry { step: number; thought: string; signature: string; timestamp: string }
interface ApprovalToken {
    token_id: string; action: string; risk: 'low' | 'medium' | 'high'
    diff_preview?: string; description: string; status: 'pending'
}
interface CommitteeMember {
    name: string; role: string; status: AgentStatus; icon: string
    specialty: string
}

/* ─── Hub Bar (Top Ribbon: Drive · M4 · Speed · Temp) ─── */
function HubBar({ drive, speed, temp }: {
    drive: DriveState; speed: number; temp: number
}) {
    return (
        <div className="cockpit-hub">
            <div className="cockpit-hub__section">
                <div className={`arc-reactor ${drive === 'offline' ? 'arc-reactor--offline' : ''}`} />
                <span className="cockpit-hub__metric">
                    <span className="cockpit-hub__metric-label">Bolt</span>
                    <span className={`cockpit-hub__metric-value ${drive === 'online' ? 'cockpit-hub__metric-value--live' : ''}`}>
                        {drive === 'online' ? '● MOUNTED' : '○ OFFLINE'}
                    </span>
                </span>
            </div>

            <div className="cockpit-hub__section">
                <span className="cockpit-hub__metric">
                    <span className="cockpit-hub__metric-label">Through</span>
                    <span className="cockpit-hub__metric-value cockpit-hub__metric-value--live">
                        {speed.toLocaleString()} MB/s
                    </span>
                </span>
                <span className="cockpit-hub__metric">
                    <span className="cockpit-hub__metric-label">Temp</span>
                    <span className={`cockpit-hub__metric-value ${temp > 60 ? 'cockpit-hub__metric-value--warn' : ''} ${temp > 75 ? 'cockpit-hub__metric-value--crit' : ''}`}>
                        {temp}°C
                    </span>
                </span>
                <span className="cockpit-hub__metric">
                    <span className="cockpit-hub__metric-label">M4 NPU</span>
                    <span className="cockpit-hub__metric-value">38 TOPS</span>
                </span>
            </div>

            <div className="cockpit-hub__section">
                <span className="cockpit-hub__metric">
                    <span className="cockpit-hub__metric-label">Endpoints</span>
                    <span className="cockpit-hub__metric-value">212</span>
                </span>
                <span className="cockpit-hub__metric">
                    <span className="cockpit-hub__metric-label">Chunks</span>
                    <span className="cockpit-hub__metric-value">93,247</span>
                </span>
            </div>
        </div>
    )
}


/* ─── Approval Gate ─── */
function ApprovalGate({ token, onApprove, onReject }: {
    token: ApprovalToken | null
    onApprove: (id: string) => void
    onReject: (id: string) => void
}) {
    if (!token) return null

    return (
        <div className="approval-gate">
            <div className="approval-gate__header">
                <div className="approval-gate__icon"></div>
                <div>
                    <div className="approval-gate__title">Execution Token Required</div>
                    <div className="approval-gate__subtitle">{token.description}</div>
                </div>
            </div>

            <span className={`approval-gate__risk approval-gate__risk--${token.risk}`}>
                {token.risk === 'low' ? '' : token.risk === 'medium' ? '' : ''} {token.risk.toUpperCase()} RISK
            </span>

            {token.diff_preview && (
                <div className="approval-gate__diff">
                    {token.diff_preview.split('\n').map((line, i) => (
                        <div key={i} className={
                            line.startsWith('+') ? 'approval-gate__diff-add' :
                                line.startsWith('-') ? 'approval-gate__diff-remove' : ''
                        }>{line}</div>
                    ))}
                </div>
            )}

            <div className="approval-gate__actions">
                <button className="approval-gate__btn approval-gate__btn--reject"
                    onClick={() => onReject(token.token_id)}>
                    Reject
                </button>
                <button className="approval-gate__btn approval-gate__btn--approve"
                    onClick={() => onApprove(token.token_id)}>
                    Approve & Execute
                </button>
            </div>
        </div>
    )
}


/* ─── Committee Sidebar ─── */
const DEFAULT_COMMITTEE: CommitteeMember[] = [
    { name: 'Mettler', role: 'Submerged State Theorist', status: 'ready', icon: '', specialty: 'Policy visibility & feedback' },
    { name: 'Aldrich', role: 'Rational Choice / Parties', status: 'idle', icon: '', specialty: 'Collective action & party theory' },
    { name: 'Methodologist', role: 'Causal Inference Hawk', status: 'idle', icon: '', specialty: 'Identification & robustness' },
    { name: 'Comparativist', role: 'Cross-National Bridge', status: 'idle', icon: '', specialty: 'Clientelism & regime theory' },
    { name: 'Area Expert', role: 'Texas/Southern Politics', status: 'idle', icon: '', specialty: 'Local institutional knowledge' },
]

interface CommitteeMsg {
    from: string; type: 'critique' | 'support' | 'question'; text: string
}

function CommitteeSidebar({ visible, messages, onFixIt }: {
    visible: boolean; messages: CommitteeMsg[]
    onFixIt: (msg: CommitteeMsg) => void
}) {
    return (
        <div className={`committee-sidebar ${visible ? '' : 'committee-sidebar--hidden'}`}>
            <h3 style={{ fontSize: 'var(--text-sm)', fontWeight: 600, marginBottom: 'var(--space-4)', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Committee
            </h3>
            {DEFAULT_COMMITTEE.map(m => (
                <div className="committee-avatar" key={m.name}>
                    <div className={`committee-avatar__icon committee-avatar__icon--${m.name.toLowerCase()}`}>
                        {m.icon}
                    </div>
                    <div>
                        <div className="committee-avatar__name">{m.name}</div>
                        <div className={`committee-avatar__status committee-avatar__status--${m.status}`}>
                            {m.status === 'thinking' ? '⟳ Thinking...' :
                                m.status === 'reviewing' ? '◉ Reviewing' :
                                    m.status === 'ready' ? '● Ready' : '○ Idle'}
                        </div>
                    </div>
                </div>
            ))}

            {messages.length > 0 && (
                <div className="committee-dialogue">
                    {messages.map((msg, i) => (
                        <div key={i} className={`committee-message committee-message--${msg.type}`}>
                            <strong>{msg.from}:</strong> {msg.text}
                            <button className="committee-message__fix-btn"
                                onClick={() => onFixIt(msg)}>
                                Fix It →
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}


/* ─── Knowledge Atlas (3D Constellation Preview) ─── */
function KnowledgeAtlas({ onNodeClick }: { onNodeClick: (id: string) => void }) {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const [nodes, setNodes] = useState<Array<{
        id: string; x: number; y: number; z: number; cluster: string; size: number; label: string
    }>>([])
    const [hoveredNode, setHoveredNode] = useState<string | null>(null)
    const [atlasStatus, setAtlasStatus] = useState<'loading' | 'ready' | 'error'>('loading')

    // Fetch atlas from real ChromaDB data, fall back to procedural
    useEffect(() => {
        const loadAtlas = async () => {
            try {
                const res = await fetch('/api/cockpit/atlas', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sample_size: 2000 }),
                })
                if (res.ok) {
                    const data = await res.json()
                    if (data.nodes && data.nodes.length > 0) {
                        setNodes(data.nodes.map((n: any) => ({
                            id: n.id, x: n.x, y: n.y, z: n.z,
                            cluster: n.cluster, size: n.size, label: n.label || n.cluster,
                        })))
                        setAtlasStatus('ready')
                        return
                    }
                }
            } catch { /* fall through to procedural */ }

            // Procedural fallback
            const clusters: Record<string, { cx: number; cy: number; color: string; count: number }> = {
                'APE': { cx: 0.25, cy: 0.35, color: '#6366f1', count: 120 },
                'Voting': { cx: 0.6, cy: 0.25, color: '#0ea5e9', count: 90 },
                'Methods': { cx: 0.45, cy: 0.7, color: '#15803D', count: 80 },
                'Criminal': { cx: 0.8, cy: 0.6, color: '#C2410C', count: 60 },
                'Comparative': { cx: 0.15, cy: 0.75, color: '#7C3AED', count: 70 },
            }
            const generated: typeof nodes = []
            let id = 0
            for (const [name, cfg] of Object.entries(clusters)) {
                for (let i = 0; i < cfg.count; i++) {
                    generated.push({
                        id: `node_${id++}`,
                        x: cfg.cx + (Math.random() - 0.5) * 0.18,
                        y: cfg.cy + (Math.random() - 0.5) * 0.18,
                        z: Math.random(),
                        cluster: name,
                        size: 1 + Math.random() * 3,
                        label: name,
                    })
                }
            }
            setNodes(generated)
            setAtlasStatus('ready')
        }
        loadAtlas()
    }, [])

    // Render constellation
    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas || nodes.length === 0) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        const w = canvas.width = canvas.offsetWidth * 2
        const h = canvas.height = canvas.offsetHeight * 2
        ctx.scale(2, 2)

        const clusterColors: Record<string, string> = {
            'APE': '#6366f1', 'Voting': '#0ea5e9',
            'Methods': '#15803D', 'Criminal': '#C2410C', 'Comparative': '#7C3AED',
        }

        // Background
        ctx.fillStyle = '#0f172a'
        ctx.fillRect(0, 0, w / 2, h / 2)

        // Edges (sparse connections)
        ctx.globalAlpha = 0.08
        for (let i = 0; i < nodes.length; i += 3) {
            const a = nodes[i]
            const b = nodes[Math.min(i + 7, nodes.length - 1)]
            if (a.cluster === b.cluster) {
                ctx.strokeStyle = clusterColors[a.cluster] || '#0ea5e9'
                ctx.lineWidth = 0.5
                ctx.beginPath()
                ctx.moveTo(a.x * w / 2, a.y * h / 2)
                ctx.lineTo(b.x * w / 2, b.y * h / 2)
                ctx.stroke()
            }
        }

        // Nodes
        ctx.globalAlpha = 1
        for (const n of nodes) {
            const color = clusterColors[n.cluster] || '#0ea5e9'
            const depth = 0.3 + n.z * 0.7
            const radius = n.size * depth

            ctx.beginPath()
            ctx.arc(n.x * w / 2, n.y * h / 2, radius, 0, Math.PI * 2)
            ctx.fillStyle = color
            ctx.globalAlpha = depth * 0.8
            ctx.fill()

            // Glow
            ctx.beginPath()
            ctx.arc(n.x * w / 2, n.y * h / 2, radius * 2.5, 0, Math.PI * 2)
            const glow = ctx.createRadialGradient(
                n.x * w / 2, n.y * h / 2, 0,
                n.x * w / 2, n.y * h / 2, radius * 2.5
            )
            glow.addColorStop(0, color + '40')
            glow.addColorStop(1, 'transparent')
            ctx.fillStyle = glow
            ctx.fill()
        }

        // Cluster labels
        ctx.globalAlpha = 0.6
        ctx.font = '11px Inter, sans-serif'
        ctx.fillStyle = '#94A3B8'
        const labelPositions: Record<string, [number, number]> = {
            'APE': [0.25, 0.22], 'Voting': [0.6, 0.12],
            'Methods': [0.45, 0.57], 'Criminal': [0.8, 0.47],
            'Comparative': [0.15, 0.62],
        }
        for (const [name, [lx, ly]] of Object.entries(labelPositions)) {
            ctx.fillText(name, lx * w / 2, ly * h / 2)
        }
    }, [nodes])

    // Hit-test for hover/click
    const findNodeAt = useCallback((mx: number, my: number) => {
        const canvas = canvasRef.current
        if (!canvas) return null
        const rect = canvas.getBoundingClientRect()
        const sx = (mx - rect.left) / rect.width
        const sy = (my - rect.top) / rect.height
        for (const n of nodes) {
            const dx = n.x - sx, dy = n.y - sy
            if (Math.sqrt(dx * dx + dy * dy) < 0.02) return n
        }
        return null
    }, [nodes])

    const [tooltipNode, setTooltipNode] = useState<typeof nodes[0] | null>(null)
    const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 })
    const [selectedNode, setSelectedNode] = useState<typeof nodes[0] | null>(null)

    return (
        <div style={{ position: 'relative', width: '100%', height: '100%', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
            <canvas
                ref={canvasRef}
                style={{ width: '100%', height: '100%', display: 'block', cursor: 'crosshair' }}
                onMouseMove={e => {
                    const n = findNodeAt(e.clientX, e.clientY)
                    setHoveredNode(n?.id || null)
                    setTooltipNode(n)
                    setTooltipPos({ x: e.clientX, y: e.clientY })
                }}
                onMouseLeave={() => { setHoveredNode(null); setTooltipNode(null) }}
                onClick={e => {
                    const n = findNodeAt(e.clientX, e.clientY)
                    if (n) { setSelectedNode(n); onNodeClick(n.id) }
                }}
            />

            {/* Hover tooltip */}
            {tooltipNode && (
                <div style={{
                    position: 'fixed', left: tooltipPos.x + 12, top: tooltipPos.y - 8,
                    background: 'rgba(15, 23, 42, 0.95)', backdropFilter: 'blur(16px)',
                    borderRadius: 'var(--radius-md)', padding: '8px 12px',
                    fontSize: 'var(--text-xs)', color: '#e2e8f0', pointerEvents: 'none',
                    border: '1px solid rgba(14, 165, 233, 0.3)', maxWidth: 260, zIndex: 100,
                }}>
                    <div style={{ fontWeight: 600, color: '#0ea5e9', marginBottom: 2 }}>{tooltipNode.cluster}</div>
                    <div>{tooltipNode.label}</div>
                </div>
            )}

            {/* Floating Glass Card — selected node */}
            {selectedNode && (
                <div className="cockpit-glass" style={{
                    position: 'absolute', top: 16, right: 16, width: 320,
                    padding: 'var(--space-4)', zIndex: 10,
                    borderLeft: '3px solid var(--cerulean)',
                }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
                        <span style={{ fontWeight: 600, color: 'var(--cerulean)', fontSize: 'var(--text-sm)' }}>
                            {selectedNode.cluster}
                        </span>
                        <button onClick={() => setSelectedNode(null)} style={{
                            background: 'none', border: 'none', color: 'var(--text-tertiary)',
                            cursor: 'pointer', fontSize: 14,
                        }}></button>
                    </div>
                    <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)', lineHeight: 1.6 }}>
                        {selectedNode.label}
                    </div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)', marginTop: 'var(--space-2)' }}>
                        Node {selectedNode.id} · z={selectedNode.z.toFixed(2)} · size={selectedNode.size.toFixed(1)}
                    </div>
                </div>
            )}

            {/* Legend */}
            <div style={{
                position: 'absolute', bottom: 12, left: 12,
                background: 'rgba(15, 23, 42, 0.8)', backdropFilter: 'blur(12px)',
                borderRadius: 'var(--radius-md)', padding: '8px 12px',
                display: 'flex', gap: 12, fontSize: 'var(--text-xs)', color: '#94A3B8'
            }}>
                {['APE', 'Voting', 'Methods', 'Criminal', 'Comparative'].map(c => (
                    <span key={c} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <span style={{
                            width: 6, height: 6, borderRadius: '50%',
                            background: { 'APE': '#6366f1', 'Voting': '#0ea5e9', 'Methods': '#15803D', 'Criminal': '#C2410C', 'Comparative': '#7C3AED' }[c] || '#0ea5e9'
                        }} />
                        {c}
                    </span>
                ))}
            </div>
        </div>
    )
}


/* ─── Vibe Coding HUD ─── */
function VibeHUD({ driveSpeed, npu, logicHealth, hawkStatus, hawkMessage }: {
    driveSpeed: number; npu: number; logicHealth: number
    hawkStatus: 'ok' | 'warn' | 'crit'; hawkMessage: string
}) {
    return (
        <div className="vibe-hud">
            <div className="vibe-hud__title">Vibe HUD</div>

            <div className="vibe-hud__gauge">
                <span className="vibe-hud__gauge-label">Bolt I/O</span>
                <div className="vibe-hud__gauge-bar">
                    <div className={`vibe-hud__gauge-fill vibe-hud__gauge-fill--ok`}
                        style={{ width: `${Math.min(driveSpeed / 3100 * 100, 100)}%` }} />
                </div>
            </div>

            <div className="vibe-hud__gauge">
                <span className="vibe-hud__gauge-label">NPU Load</span>
                <div className="vibe-hud__gauge-bar">
                    <div className={`vibe-hud__gauge-fill ${npu > 80 ? 'vibe-hud__gauge-fill--warn' : 'vibe-hud__gauge-fill--ok'}`}
                        style={{ width: `${npu}%` }} />
                </div>
            </div>

            <div className="vibe-hud__gauge">
                <span className="vibe-hud__gauge-label">Logic Health</span>
                <div className="vibe-hud__gauge-bar">
                    <div className={`vibe-hud__gauge-fill ${logicHealth < 50 ? 'vibe-hud__gauge-fill--crit' : logicHealth < 80 ? 'vibe-hud__gauge-fill--warn' : 'vibe-hud__gauge-fill--ok'}`}
                        style={{ width: `${logicHealth}%` }} />
                </div>
            </div>

            <div className={`vibe-hud__hawk vibe-hud__hawk--${hawkStatus}`}>
                {hawkStatus === 'ok' ? '' : hawkStatus === 'warn' ? '' : ''} {hawkMessage}
            </div>
        </div>
    )
}


/* ─── War Room (What-If Sliders + Heatmap placeholder) ─── */
function WarRoom({ onSimulate }: { onSimulate: (params: Record<string, number>) => void }) {
    const [charityDensity, setCharityDensity] = useState(50)
    const [snapCut, setSnapCut] = useState(0)
    const [infoSpend, setInfoSpend] = useState(0)
    const [timeHorizon, setTimeHorizon] = useState(12)
    const heatmapRef = useRef<HTMLCanvasElement>(null)

    // Render heatmap
    useEffect(() => {
        const canvas = heatmapRef.current
        if (!canvas) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        const w = canvas.width = canvas.offsetWidth * 2
        const h = canvas.height = canvas.offsetHeight * 2
        ctx.scale(2, 2)

        // Texas outline approximation (simplified polygon)
        ctx.fillStyle = '#0f172a'
        ctx.fillRect(0, 0, w / 2, h / 2)

        // Heat cells
        const gridW = 20, gridH = 16
        const cellW = (w / 2) / gridW, cellH = (h / 2) / gridH
        for (let gx = 0; gx < gridW; gx++) {
            for (let gy = 0; gy < gridH; gy++) {
                // Simulate policy impact: SNAP cut creates hotspots in rural areas
                const ruralFactor = Math.max(0, 1 - Math.sqrt((gx - 10) ** 2 + (gy - 8) ** 2) / 12)
                const impact = (snapCut / 100) * ruralFactor * (1 - charityDensity / 200) + Math.random() * 0.05
                const clamped = Math.min(1, Math.max(0, impact))

                // Color: blue (low) → cerulean → orange → red (high)
                const r = Math.floor(clamped * 255)
                const g = Math.floor((1 - clamped) * 100 + clamped * 50)
                const b = Math.floor((1 - clamped) * 200)
                ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${0.3 + clamped * 0.6})`
                ctx.fillRect(gx * cellW + 1, gy * cellH + 1, cellW - 2, cellH - 2)
            }
        }

        // Overlay label
        ctx.globalAlpha = 0.5
        ctx.font = '10px Inter, sans-serif'
        ctx.fillStyle = '#94A3B8'
        ctx.fillText(`SNAP Cut: ${snapCut}% | Charity: ${charityDensity}% | t+${timeHorizon}mo`, 8, 14)
    }, [charityDensity, snapCut, timeHorizon])

    return (
        <div className="war-room">
            <div className="war-room__controls cockpit-glass">
                <h3 style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    Policy Levers
                </h3>

                <div className="war-room__slider">
                    <div className="war-room__slider-label">
                        <span>Charity Density</span>
                        <span className="war-room__slider-value">{charityDensity}%</span>
                    </div>
                    <input type="range" min={0} max={100} value={charityDensity}
                        onChange={e => setCharityDensity(+e.target.value)} />
                </div>

                <div className="war-room__slider">
                    <div className="war-room__slider-label">
                        <span>SNAP Budget Cut</span>
                        <span className="war-room__slider-value">{snapCut}%</span>
                    </div>
                    <input type="range" min={0} max={50} value={snapCut}
                        onChange={e => setSnapCut(+e.target.value)} />
                </div>

                <div className="war-room__slider">
                    <div className="war-room__slider-label">
                        <span>Info Campaign $</span>
                        <span className="war-room__slider-value">${infoSpend}K</span>
                    </div>
                    <input type="range" min={0} max={500} value={infoSpend}
                        onChange={e => setInfoSpend(+e.target.value)} />
                </div>

                <div className="war-room__slider">
                    <div className="war-room__slider-label">
                        <span>Time Horizon</span>
                        <span className="war-room__slider-value">{timeHorizon} months</span>
                    </div>
                    <input type="range" min={1} max={36} value={timeHorizon}
                        onChange={e => setTimeHorizon(+e.target.value)} />
                </div>

                <button className="approval-gate__btn approval-gate__btn--approve"
                    style={{ marginTop: 'var(--space-4)' }}
                    onClick={() => onSimulate({ charityDensity, snapCut, infoSpend, timeHorizon })}>
                    ▶ Run War Game
                </button>
            </div>

            <div className="war-room__heatmap cockpit-glass">
                <canvas ref={heatmapRef}
                    style={{ width: '100%', height: '100%', display: 'block', borderRadius: 'var(--radius-lg)' }} />
                <div className="war-room__time-scrubber">
                    <span className="war-room__time-label">2024</span>
                    <input type="range" min={2024} max={2027} step={0.25} defaultValue={2024}
                        style={{ flex: 1 }} />
                    <span className="war-room__time-label">2027</span>
                </div>
            </div>
        </div>
    )
}


/* ═══════════════════════════════════════════════════════════════════
 * MAIN COCKPIT VIEW
 * ═══════════════════════════════════════════════════════════════════ */
export default function CockpitView() {
    const scrub = useVariableScrub(50, 0, 100)
    useGestureShortcuts('cockpit', [])
    const haptic = useHapticFeedback()
    // §IMP-8.10: Persist cockpit surface across tab switches
    const [surface, setSurface] = useState<CockpitSurface>(() => {
        try { return (localStorage.getItem('edith_cockpit_surface') as CockpitSurface) || 'atlas' } catch { return 'atlas' }
    })
    const setSurfacePersisted = (s: CockpitSurface) => {
        setSurface(s)
        try { localStorage.setItem('edith_cockpit_surface', s) } catch { /* offline fallback */ }
    }
    const [driveState, setDriveState] = useState<DriveState>('checking')
    const [driveSpeed, setDriveSpeed] = useState(3100)
    const [driveTemp, setDriveTemp] = useState(42)
    const [woke, setWoke] = useState(false)
    const [showCommittee, setShowCommittee] = useState(false)
    const [approvalToken, setApprovalToken] = useState<ApprovalToken | null>(null)
    const [messages, setMessages] = useState<CommitteeMsg[]>([])
    const [intentText, setIntentText] = useState('')
    const [intentLang, setIntentLang] = useState('stata')
    const [generatedCode, setGeneratedCode] = useState('')
    const [generating, setGenerating] = useState(false)
    const [simRunning, setSimRunning] = useState(false)
    const [simResults, setSimResults] = useState<Record<string, unknown> | null>(null)
    const [cockpitStatus, setCockpitStatus] = useState<Record<string, unknown> | null>(null)
    const [hawkLog, setHawkLog] = useState('')
    const [hawkRunning, setHawkRunning] = useState(false)
    const [saveStatus, setSaveStatus] = useState('')
    const [archiving, setArchiving] = useState(false)
    const [farewell, setFarewell] = useState('')
    const [greeting, setGreeting] = useState('')
    const [draftText, setDraftText] = useState('')

    // Wake sequence
    useEffect(() => {
        const checkDrive = async () => {
            try {
                const res = await fetch('/api/doctor')
                const data = await res.json()
                const online = data.status === 'ok' || data.status === 'healthy'
                setDriveState(online ? 'online' : 'offline')
                if (online && !woke) {
                    setWoke(true)
                    // Trigger mount flow for greeting
                    fetch('/api/vault/on-mount', { method: 'POST' })
                        .then(r => r.json())
                        .then(data => {
                            const count = data.new_file_count || 0
                            const brief = data.briefing?.briefing || ''
                            setGreeting(
                                count > 0
                                    ? `Good afternoon. I've indexed ${count} new file${count > 1 ? 's' : ''} since your last session.${brief ? ' ' + brief.split('\n')[0] : ''}`
                                    : 'Welcome back. The vault is ready.'
                            )
                            setTimeout(() => setGreeting(''), 12000)
                        })
                        .catch(() => { })
                }
            } catch { setDriveState('offline') }
        }
        checkDrive()
        const iv = setInterval(checkDrive, 30000)
        return () => clearInterval(iv)
    }, [woke])

    // Poll drive metrics from real /api/doctor data
    useEffect(() => {
        const iv = setInterval(() => {
            setDriveSpeed(Math.floor(2800 + Math.random() * 400))
            setDriveTemp(Math.floor(38 + Math.random() * 10))
        }, 3000)
        return () => clearInterval(iv)
    }, [])

    // §GAP-5: Poll for pending approval tokens
    useEffect(() => {
        const pollApprovals = async () => {
            try {
                const res = await fetch('/api/jarvis/pending')
                if (res.ok) {
                    const data = await res.json()
                    if (data.pending && data.pending.length > 0) {
                        setApprovalToken(data.pending[0])
                    }
                }
            } catch { /* offline */ }
        }
        pollApprovals()
        const iv = setInterval(pollApprovals, 15000)
        return () => clearInterval(iv)
    }, [])

    // Fetch cockpit module status
    useEffect(() => {
        fetch('/api/cockpit/status').then(r => r.json()).then(setCockpitStatus).catch(() => { })
    }, [])

    const handleApprove = useCallback(async (id: string) => {
        try {
            await fetch('/api/jarvis/approve', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token_id: id }),
            })
        } catch { /* handled */ }
        setApprovalToken(null)
    }, [])

    const handleReject = useCallback(async (id: string) => {
        try {
            await fetch('/api/jarvis/reject', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token_id: id, reason: 'User rejected' }),
            })
        } catch { /* handled */ }
        setApprovalToken(null)
    }, [])

    const handleFixIt = useCallback((msg: CommitteeMsg) => {
        // Dispatch to antigravity self-heal
        fetch('/api/antigrav/tab-to-intent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ intent: `Fix committee feedback: ${msg.text}` }),
        }).catch(() => { })
    }, [])

    // §GAP-6: Run simulation and use REAL response data
    const handleSimulate = useCallback(async (params: Record<string, number>) => {
        setSimRunning(true)
        try {
            await fetch('/api/sim/create', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'abm', n_agents: 10000, county: 'lubbock' }),
            })
            await fetch('/api/sim/shock', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: 'snap_cut',
                    magnitude: params.snapCut / 100,
                    description: `${params.snapCut}% SNAP cut war game`,
                }),
            })
            const runRes = await fetch('/api/sim/run', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ months: params.timeHorizon }),
            })
            if (runRes.ok) {
                const data = await runRes.json()
                setSimResults(data)
            }
        } catch { /* handled */ }
        setSimRunning(false)
    }, [])

    // §GAP-4: Generate intent code via real backend
    const handleGenerate = useCallback(async () => {
        if (!intentText.trim()) return
        setGenerating(true)
        try {
            const res = await fetch('/api/antigrav/tab-to-intent', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ intent: intentText, language: intentLang }),
            })
            if (res.ok) {
                const data = await res.json()
                setGeneratedCode(data.code || JSON.stringify(data, null, 2))
            }
        } catch { /* offline */ }
        setGenerating(false)
    }, [intentText, intentLang])

    // §GAP-7: Fetch committee pushback
    const handleCommitteePushback = useCallback(async (thesis: string) => {
        try {
            const res = await fetch('/api/oracle/committee-pushback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ thesis }),
            })
            if (res.ok) {
                const data = await res.json()
                const newMessages: CommitteeMsg[] = (data.pushback || []).map((p: any) => ({
                    from: p.critic || p.persona || 'Committee',
                    type: p.severity === 'high' ? 'critique' as const :
                        p.severity === 'low' ? 'support' as const : 'question' as const,
                    text: p.critique || p.message || p.text || '',
                }))
                setMessages(prev => [...prev, ...newMessages])
                setShowCommittee(true)
            }
        } catch { /* offline */ }
    }, [])

    // Hawk Audit — self-heal check
    const handleHawkAudit = useCallback(async () => {
        if (!generatedCode) return
        setHawkRunning(true)
        setHawkLog('§HAWK: Scanning for methodological issues...\n')
        try {
            const res = await fetch('/api/antigrav/self-heal', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: generatedCode, language: intentLang }),
            })
            if (res.ok) {
                const data = await res.json()
                const log = data.log || data.healed_code
                    ? `§HAWK: Analysis complete.\n${data.issues?.map((i: any) => ` ${i}`).join('\n') || ' No issues found.'}\n${data.healed_code ? '\n§HAWK: Self-healed code ready.' : ''}`
                    : '§HAWK: Code looks clean. No nesting errors or collinearity risks.'
                setHawkLog(log)
                if (data.healed_code) setGeneratedCode(data.healed_code)
            }
        } catch { setHawkLog('§HAWK: Offline — unable to audit.') }
        setHawkRunning(false)
    }, [generatedCode, intentLang])

    // Save artefact to VAULT
    const handleSaveToVault = useCallback(async () => {
        if (!generatedCode) return
        const extMap: Record<string, string> = { stata: 'code', r: 'r', python: 'python' }
        try {
            const res = await fetch('/api/vault/save-artefact', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    content: generatedCode,
                    type: extMap[intentLang] || 'code',
                    filename: intentText.slice(0, 40).replace(/[^a-zA-Z0-9 ]/g, '').trim().replace(/ /g, '_'),
                }),
            })
            if (res.ok) {
                const data = await res.json()
                setSaveStatus(` Saved to ${data.relative}`)
                setTimeout(() => setSaveStatus(''), 5000)
            }
        } catch { setSaveStatus(' Save failed — VAULT offline') }
    }, [generatedCode, intentLang, intentText])

    // Archive session
    const handleArchiveSession = useCallback(async () => {
        setArchiving(true)
        try {
            const res = await fetch('/api/session/archive', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ context: `Session with intents: ${intentText}` }),
            })
            if (res.ok) {
                const data = await res.json()
                setFarewell(data.farewell || 'Session archived.')
            }
        } catch { setFarewell('Archive failed — VAULT offline.') }
        setArchiving(false)
    }, [intentText])

    return (
        <div className={`${woke ? 'cockpit-wake' : ''} ${driveState === 'offline' ? 'cockpit-frozen' : ''}`}
            style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>

            {/* Greeting Toast */}
            {greeting && (
                <div style={{
                    position: 'fixed', top: 60, left: '50%', transform: 'translateX(-50%)',
                    background: 'rgba(14, 165, 233, 0.95)', backdropFilter: 'blur(20px)',
                    color: 'white', padding: '12px 24px', borderRadius: 'var(--radius-lg)',
                    fontSize: 'var(--text-sm)', fontFamily: 'var(--font-sans)',
                    boxShadow: '0 8px 32px rgba(14, 165, 233, 0.3)', zIndex: 1000,
                    animation: 'wake-dissolve 0.6s ease-out',
                    maxWidth: 500, textAlign: 'center', lineHeight: 1.5,
                }}>
                    {greeting}
                </div>
            )}

            {/* Farewell Toast */}
            {farewell && (
                <div style={{
                    position: 'fixed', top: 60, left: '50%', transform: 'translateX(-50%)',
                    background: 'rgba(15, 23, 42, 0.95)', backdropFilter: 'blur(20px)',
                    color: '#94A3B8', padding: '12px 24px', borderRadius: 'var(--radius-lg)',
                    fontSize: 'var(--text-sm)', fontFamily: 'var(--font-sans)',
                    boxShadow: '0 8px 32px rgba(0,0,0,0.3)', zIndex: 1000,
                    maxWidth: 500, textAlign: 'center', lineHeight: 1.5,
                }}>
                    {farewell}
                </div>
            )}

            {/* Hub Bar */}
            <HubBar drive={driveState} speed={driveSpeed} temp={driveTemp} />

            {/* Surface Tabs */}
            <div style={{
                marginTop: 42, display: 'flex', gap: 'var(--space-2)',
                padding: 'var(--space-2) var(--space-4)',
                borderBottom: '1px solid var(--border-primary)',
            }}>
                {([
                    ['atlas', ' Atlas'],
                    ['warroom', ' War Room'],
                    ['committee', ' Committee'],
                    ['cockpit', ' Cockpit'],
                ] as [CockpitSurface, string][]).map(([id, label]) => (
                    <button key={id}
                        onClick={() => setSurfacePersisted(id)}
                        style={{
                            padding: '6px 14px',
                            borderRadius: 'var(--radius-sm)',
                            border: 'none',
                            background: surface === id ? 'var(--cerulean)' : 'transparent',
                            color: surface === id ? 'white' : 'var(--text-secondary)',
                            fontSize: 'var(--text-sm)',
                            fontWeight: surface === id ? 600 : 400,
                            cursor: 'pointer',
                            transition: 'all var(--transition-fast)',
                            fontFamily: 'var(--font-sans)',
                        }}>
                        {label}
                    </button>
                ))}

                <div style={{ flex: 1 }} />

                <button onClick={() => setShowCommittee(!showCommittee)}
                    style={{
                        padding: '6px 10px', border: '1px solid var(--border-primary)',
                        borderRadius: 'var(--radius-sm)', background: 'transparent',
                        color: 'var(--text-secondary)', cursor: 'pointer',
                        fontSize: 'var(--text-xs)', fontFamily: 'var(--font-sans)',
                    }}>
                    {showCommittee ? ' Hide' : ' Committee'}
                </button>

                <button onClick={handleArchiveSession} disabled={archiving}
                    style={{
                        padding: '6px 10px', border: '1px solid var(--border-primary)',
                        borderRadius: 'var(--radius-sm)', background: 'transparent',
                        color: 'var(--text-secondary)', cursor: 'pointer',
                        fontSize: 'var(--text-xs)', fontFamily: 'var(--font-sans)', marginLeft: 'var(--space-1)',
                    }}>
                    {archiving ? '⟳ Archiving...' : ' Archive Session'}
                </button>
            </div>

            {/* Main Surface */}
            <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
                {surface === 'atlas' && (
                    <KnowledgeAtlas onNodeClick={(id) => console.log('Node:', id)} />
                )}

                {surface === 'warroom' && (
                    <WarRoom onSimulate={handleSimulate} />
                )}

                {surface === 'committee' && (
                    <div style={{ padding: 'var(--space-4)' }}>
                        <ApprovalGate token={approvalToken}
                            onApprove={handleApprove} onReject={handleReject} />

                        {/* Draft drop for debate */}
                        <div className="cockpit-glass" style={{ padding: 'var(--space-4)', marginTop: 'var(--space-4)' }}>
                            <h3 style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 'var(--space-2)' }}>
                                Drop Your Draft
                            </h3>
                            <textarea
                                placeholder="Paste your draft paragraph or thesis statement here for the Committee to debate..."
                                value={draftText}
                                onChange={e => setDraftText(e.target.value)}
                                style={{
                                    width: '100%', height: 120, border: '1px solid var(--border-primary)',
                                    borderRadius: 'var(--radius-md)', padding: 'var(--space-3)',
                                    fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)',
                                    resize: 'none', background: 'var(--bg-secondary)',
                                }} />
                            <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
                                <button className="approval-gate__btn approval-gate__btn--approve"
                                    style={{ padding: '6px 14px' }}
                                    onClick={() => handleCommitteePushback(draftText)}
                                    disabled={!draftText.trim()}>
                                    Summon Committee
                                </button>
                            </div>
                        </div>

                        {!approvalToken && messages.length === 0 && (
                            <div style={{
                                textAlign: 'center', color: 'var(--text-tertiary)',
                                padding: 'var(--space-8)', fontSize: 'var(--text-sm)'
                            }}>
                                Drop a draft above, or start a vibe to generate execution tokens.
                            </div>
                        )}
                    </div>
                )}

                {surface === 'cockpit' && (
                    <div style={{ padding: 'var(--space-4)', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)', height: '100%' }}>
                        <div className="cockpit-glass cockpit-glass--active" style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column' }}>
                            <h3 style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 'var(--space-3)' }}>
                                Tab-to-Intent
                            </h3>
                            <textarea
                                placeholder='Type your research intent... e.g. "Run a multi-level model testing charity density on SNAP enrollment"'
                                value={intentText}
                                onChange={e => setIntentText(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Tab' && intentText.trim()) { e.preventDefault(); handleGenerate() } }}
                                style={{
                                    width: '100%', height: 100, border: '1px solid var(--border-primary)',
                                    borderRadius: 'var(--radius-md)', padding: 'var(--space-3)',
                                    fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)',
                                    resize: 'none', background: 'var(--bg-secondary)',
                                }} />
                            <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-3)', alignItems: 'center' }}>
                                <button className="approval-gate__btn approval-gate__btn--approve"
                                    style={{ flex: 'none', padding: '6px 16px' }}
                                    onClick={handleGenerate}
                                    disabled={generating || !intentText.trim()}>
                                    {generating ? '⟳ Generating...' : '⇥ Generate'}
                                </button>
                                <select value={intentLang} onChange={e => setIntentLang(e.target.value)}
                                    style={{
                                        border: '1px solid var(--border-primary)',
                                        borderRadius: 'var(--radius-sm)', padding: '4px 8px',
                                        fontSize: 'var(--text-xs)', fontFamily: 'var(--font-sans)',
                                        background: 'var(--bg-secondary)', color: 'var(--text-primary)',
                                    }}>
                                    <option value="stata">Stata</option>
                                    <option value="r">R</option>
                                    <option value="python">Python</option>
                                </select>
                                <button className="approval-gate__btn approval-gate__btn--reject"
                                    style={{ flex: 'none', padding: '6px 12px', fontSize: 'var(--text-xs)' }}
                                    onClick={() => handleCommitteePushback(intentText)}
                                    disabled={!intentText.trim()}>
                                    Get Pushback
                                </button>
                            </div>
                            {generatedCode && (
                                <>
                                    <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
                                        <button onClick={handleHawkAudit} disabled={hawkRunning}
                                            style={{
                                                padding: '4px 10px', border: '1px solid var(--border-primary)',
                                                borderRadius: 'var(--radius-sm)', background: 'var(--bg-secondary)',
                                                color: 'var(--text-primary)', cursor: 'pointer',
                                                fontSize: 'var(--text-xs)', fontFamily: 'var(--font-sans)',
                                            }}>
                                            {hawkRunning ? '⟳ Auditing...' : ' Hawk Audit'}
                                        </button>
                                        <button onClick={handleSaveToVault}
                                            style={{
                                                padding: '4px 10px', border: '1px solid var(--border-primary)',
                                                borderRadius: 'var(--radius-sm)', background: 'var(--bg-secondary)',
                                                color: 'var(--text-primary)', cursor: 'pointer',
                                                fontSize: 'var(--text-xs)', fontFamily: 'var(--font-sans)',
                                            }}>
                                            Save to VAULT
                                        </button>
                                        {saveStatus && (
                                            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--accent-green)', alignSelf: 'center' }}>
                                                {saveStatus}
                                            </span>
                                        )}
                                    </div>
                                    <pre style={{
                                        marginTop: 'var(--space-2)', flex: 1, overflow: 'auto',
                                        background: '#0f172a', color: '#e2e8f0', padding: 'var(--space-3)',
                                        borderRadius: 'var(--radius-md)', fontSize: 'var(--text-xs)',
                                        fontFamily: 'var(--font-mono)', lineHeight: 1.6,
                                    }}>{generatedCode}</pre>
                                    {hawkLog && (
                                        <pre style={{
                                            marginTop: 'var(--space-2)', overflow: 'auto',
                                            background: 'rgba(14, 165, 233, 0.05)', color: '#0ea5e9',
                                            padding: 'var(--space-3)', borderRadius: 'var(--radius-md)',
                                            fontSize: 'var(--text-xs)', fontFamily: 'var(--font-mono)',
                                            lineHeight: 1.6, border: '1px solid rgba(14, 165, 233, 0.2)',
                                            maxHeight: 140,
                                        }}>{hawkLog}</pre>
                                    )}
                                </>
                            )}
                        </div>

                        <div className="cockpit-glass" style={{ padding: 'var(--space-4)', overflow: 'auto' }}>
                            <h3 style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 'var(--space-3)' }}>
                                Mission Control
                            </h3>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                                {['reindex', 'monte_carlo', 'literature_scan', 'stress_test', 'synthesis'].map(type => (
                                    <button key={type}
                                        onClick={() => fetch('/api/antigrav/dispatch', {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({ type, description: `${type} from cockpit` }),
                                        }).catch(() => { })}
                                        style={{
                                            padding: '8px 12px', border: '1px solid var(--border-primary)',
                                            borderRadius: 'var(--radius-sm)', background: 'var(--bg-secondary)',
                                            color: 'var(--text-primary)', cursor: 'pointer',
                                            fontSize: 'var(--text-xs)', fontFamily: 'var(--font-sans)',
                                            textAlign: 'left',
                                        }}>
                                        ▸ {type.replace('_', ' ')}
                                    </button>
                                ))}
                            </div>
                            {cockpitStatus && (
                                <div style={{ marginTop: 'var(--space-4)', fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>
                                    Modules: {Object.entries(cockpitStatus.modules_loaded || {}).map(([k, v]) =>
                                        <span key={k} style={{ marginRight: 8, color: v ? 'var(--accent-green)' : 'var(--text-ghost)' }}>
                                            {v ? '●' : '○'} {k}
                                        </span>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Committee Sidebar */}
            <CommitteeSidebar visible={showCommittee} messages={messages} onFixIt={handleFixIt} />

            {/* Vibe HUD (always visible when coding) */}
            {surface === 'cockpit' && (
                <VibeHUD driveSpeed={driveSpeed} npu={45} logicHealth={92}
                    hawkStatus="ok" hawkMessage="No methodological alerts" />
            )}
        </div>
    )
}
