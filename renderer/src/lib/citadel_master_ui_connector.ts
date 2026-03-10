/**
 * Citadel Master UI Connector — Unified State Controller
 * ═══════════════════════════════════════════════════════════
 * The central nervous system that maps every backend metabolic
 * endpoint to a frontend glow, pulse, or state change.
 *
 * Architecture:
 *   CitadelBus (singleton) polls /api/hud/snapshot every 5s,
 *   digests it into SpineState, and broadcasts to all subscribers.
 *   Every panel uses useCitadelState() to react.
 *
 * Focus Relay:
 *   citadelBus.focusPaper("Aldrich 2005", path)
 *     -> POST /api/bridge/focus/paper
 *     -> FocusManager broadcasts to all 131 modules
 *     -> InspectorPanel shows forensic audit
 *     -> MapPanel centers 3D Atlas on that node
 *
 * Collapse (Sovereign Shutdown):
 *   citadelBus.collapse()
 *     -> POST /api/master/collapse
 *     -> citadel_connectome_master compresses to Bolt
 *     -> M4 RAM purged, 1TB soul on physical drive only
 */

/* ─── Types ────────────────────────────────────────────────────── */

export type BioState = 'flow' | 'contradiction' | 'discovery' | 'idle'
export type HwState = 'flow' | 'dream' | 'idle' | 'disconnected'
export type LobeStatus = 'active' | 'debating' | 'sleeping' | 'idle'
export type BootPhase = 'idle' | 'booting' | 'ready' | 'failed'

export interface SpineState {
    /** Bioluminescent state for fiber border */
    bioState: BioState
    /** Hardware pulse state (Bolt heartbeat) */
    hwState: HwState
    /** Whether auto-healing is active */
    healing: boolean
    /** Bolt throughput in MB/s */
    throughputMbps: number
    /** Lobe status map */
    lobes: Record<string, LobeStatus>
    /** Currently focused paper/concept */
    focus: FocusContext | null
    /** Boot sequence phase */
    boot: BootPhase
    /** Boot progress 0-100 */
    bootProgress: number
    /** Boot message */
    bootMessage: string
    /** Last update timestamp */
    lastUpdate: number
}

export interface FocusContext {
    type: 'paper' | 'concept' | 'chapter' | 'dataset'
    id: string
    title: string
    metadata?: Record<string, any>
}

/** Endpoint to UI mapping entry */
export interface MetabolicRoute {
    endpoint: string
    method: 'GET' | 'POST'
    uiTarget: string
    glowVariable: string
    description: string
}

/* ═══════════════════════════════════════════════════════════════════
   Metabolic Route Map — Every backend nerve, every frontend glow
   ═══════════════════════════════════════════════════════════════════ */

export const METABOLIC_ROUTES: MetabolicRoute[] = [
    // ── Hardware & Vitals ──
    { endpoint: '/api/hud/snapshot', method: 'GET', uiTarget: 'NeuralHudPanel', glowVariable: '--bolt-glow', description: 'Full brain state for HUD' },
    { endpoint: '/api/monitor/vitals', method: 'GET', uiTarget: 'NavRail.HwPulse', glowVariable: '--hw-pulse-color', description: 'CPU, memory, Bolt, thermal' },
    { endpoint: '/api/monitor/heal', method: 'POST', uiTarget: 'NavRail.HealButton', glowVariable: '--heal-glow', description: 'Self-heal broken file link' },
    { endpoint: '/api/monitor/integrity', method: 'GET', uiTarget: 'DoctorPanel', glowVariable: '--integrity-status', description: 'Full vault integrity scan' },

    // ── Bridge & Focus ──
    { endpoint: '/api/bridge/focus/paper', method: 'POST', uiTarget: 'Global.AllPanels', glowVariable: '--focus-signal', description: 'Focus on a paper' },
    { endpoint: '/api/bridge/focus/concept', method: 'POST', uiTarget: 'Global.AllPanels', glowVariable: '--focus-signal', description: 'Focus on a concept' },
    { endpoint: '/api/bridge/focus/chapter', method: 'POST', uiTarget: 'Global.AllPanels', glowVariable: '--focus-signal', description: 'Focus on a chapter' },
    { endpoint: '/api/bridge/status', method: 'GET', uiTarget: 'CockpitPanel', glowVariable: '--bridge-status', description: 'Bridge focus + pipeline status' },
    { endpoint: '/api/bridge/run', method: 'POST', uiTarget: 'CockpitPanel', glowVariable: '--cockpit-action', description: 'Execute a cockpit command' },
    { endpoint: '/api/bridge/stage', method: 'POST', uiTarget: 'CockpitPanel.LiveSwap', glowVariable: '--stage-signal', description: 'Stage dataset into Live Swap' },
    { endpoint: '/api/bridge/pipe', method: 'POST', uiTarget: 'NotesPanel', glowVariable: '--pipe-status', description: 'Stata -> Annotator -> Notion' },

    // ── Connectome & Logic ──
    { endpoint: '/api/connectome/audit', method: 'POST', uiTarget: 'NeuralHudPanel.Pulse', glowVariable: '--logic-pulse-action', description: 'Logic audit on a claim' },
    { endpoint: '/api/connectome/causal-proof', method: 'POST', uiTarget: 'InspectorPanel', glowVariable: '--causal-ray-color', description: 'Causal evidence for claim' },

    // ── Socratic Chamber ──
    { endpoint: '/api/socratic/chamber-state', method: 'GET', uiTarget: 'SocraticChamberPanel', glowVariable: '--sage-glow', description: 'Roundtable state' },
    { endpoint: '/api/socratic/committee', method: 'POST', uiTarget: 'SocraticChamberPanel.Feed', glowVariable: '--needle-spark', description: 'Convene the Sages' },
    { endpoint: '/api/socratic/challenge', method: 'POST', uiTarget: 'SocraticChamberPanel.Feed', glowVariable: '--challenge-glow', description: 'Issue adversarial challenge' },
    { endpoint: '/api/socratic/resolve', method: 'POST', uiTarget: 'SocraticChamberPanel.Feed', glowVariable: '--resolve-glow', description: 'Resolve a challenge' },
    { endpoint: '/api/socratic/rigor', method: 'POST', uiTarget: 'SocraticChamberPanel.Sliders', glowVariable: '--rigor-level', description: 'Adjust adversarial rigor' },

    // ── Paradigm & Theory ──
    { endpoint: '/api/monitor/paradigm', method: 'POST', uiTarget: 'NeuralHudPanel.Paradigm', glowVariable: '--paradigm-color', description: 'Toggle theoretical paradigm' },
    { endpoint: '/api/monitor/paradigms', method: 'GET', uiTarget: 'NeuralHudPanel.Paradigm', glowVariable: '--paradigm-list', description: 'List available paradigms' },

    // ── Master Lifecycle ──
    { endpoint: '/api/master/ignite', method: 'POST', uiTarget: 'Global.Boot', glowVariable: '--ignition-status', description: '10-point ignition sequence' },
    { endpoint: '/api/master/metabolize', method: 'POST', uiTarget: 'NeuralHudPanel', glowVariable: '--metabolic-status', description: 'Metabolize a thought' },
    { endpoint: '/api/master/dream', method: 'POST', uiTarget: 'NavRail.HwPulse', glowVariable: '--dream-mode', description: 'Trigger dream synthesis' },
    { endpoint: '/api/master/deep-click', method: 'POST', uiTarget: 'InspectorPanel', glowVariable: '--deep-click', description: 'Deep-click a claim' },
    { endpoint: '/api/master/collapse', method: 'POST', uiTarget: 'Global.Shutdown', glowVariable: '--collapse-phase', description: 'Sovereign shutdown to Bolt' },
    { endpoint: '/api/master/hud', method: 'GET', uiTarget: 'NeuralHudPanel', glowVariable: '--master-hud', description: 'Master HUD state' },

    // ── Ghost Variables ──
    { endpoint: '/api/monitor/ghost-variables', method: 'POST', uiTarget: 'NeuralHudPanel.Ghosts', glowVariable: '--ghost-glow', description: 'Find omitted variables' },
    { endpoint: '/api/monitor/overnight', method: 'GET', uiTarget: 'NeuralHudPanel.Ghosts', glowVariable: '--overnight-status', description: 'Overnight metacognitive scan' },
]

/* ─── Subscriber System ────────────────────────────────────────── */

type Listener = (state: SpineState) => void

const DEFAULT_STATE: SpineState = {
    bioState: 'idle',
    hwState: 'idle',
    healing: false,
    throughputMbps: 0,
    lobes: {
        cortex: 'idle',
        hippocampus: 'idle',
        thalamus: 'idle',
        rem: 'idle',
        socratic: 'idle',
        connectome: 'idle',
    },
    focus: null,
    boot: 'idle',
    bootProgress: 0,
    bootMessage: '',
    lastUpdate: 0,
}

/* ═══════════════════════════════════════════════════════════════════
   CitadelBus — The Central Nervous System
   ═══════════════════════════════════════════════════════════════════ */

class CitadelBus {
    private state: SpineState = { ...DEFAULT_STATE }
    private listeners: Set<Listener> = new Set()
    private pollId: ReturnType<typeof setInterval> | null = null

    /** Subscribe to state changes */
    subscribe(listener: Listener): () => void {
        this.listeners.add(listener)
        listener(this.state) // immediate initial state
        return () => this.listeners.delete(listener)
    }

    /** Get current state snapshot */
    getState(): Readonly<SpineState> {
        return this.state
    }

    /** Update state + notify all listeners */
    private setState(partial: Partial<SpineState>) {
        this.state = { ...this.state, ...partial, lastUpdate: Date.now() }
        this.listeners.forEach(fn => fn(this.state))
    }

    /* ── Polling ─────────────────────────────────────────────── */

    /** Start polling the HUD snapshot for global state */
    startPolling(intervalMs = 5000) {
        if (this.pollId) return
        this.poll()
        this.pollId = setInterval(() => this.poll(), intervalMs)
    }

    stopPolling() {
        if (this.pollId) {
            clearInterval(this.pollId)
            this.pollId = null
        }
    }

    private async poll() {
        try {
            const res = await fetch('/api/hud/snapshot')
            if (!res.ok) return
            const snap = await res.json()
            this.digestSnapshot(snap)
        } catch {
            this.setState({ hwState: 'disconnected', bioState: 'idle' })
        }
    }

    /** Digest a HUD snapshot into SpineState */
    private digestSnapshot(snap: any) {
        const audit = snap.audit || {}
        const metabolic = snap.metabolic_stream || {}
        const dreams = snap.dreams || {}
        const brain = snap.brain || {}
        const bolt = snap.bolt || {}

        // Derive bio state
        let bioState: BioState = 'idle'
        const hudAction = audit.hud_action || 'none'
        if (hudAction === 'wiggle' || hudAction === 'dim') bioState = 'contradiction'
        else if (dreams.status === 'active' && (dreams.dream_count || 0) > 0) bioState = 'discovery'
        else if ((metabolic.throughput_mbps || 0) > 1500) bioState = 'flow'

        // Derive HW state
        let hwState: HwState = 'idle'
        if (!bolt.connected) hwState = 'disconnected'
        else if (brain.state === 'dreaming') hwState = 'dream'
        else if ((metabolic.throughput_mbps || 0) > 1500) hwState = 'flow'

        // Derive lobe states
        const lobes: Record<string, LobeStatus> = {}
        const brainLobes = brain.lobes || {}
        for (const [key, val] of Object.entries(brainLobes) as [string, any][]) {
            if (val.status === 'active') lobes[key] = 'active'
            else if (val.status === 'debating') lobes[key] = 'debating'
            else if (val.status === 'dreaming') lobes[key] = 'sleeping'
            else lobes[key] = 'idle'
        }

        // Healing check
        const healing = !!(snap.vitals?.auto_heal_active)

        this.setState({
            bioState,
            hwState,
            healing,
            throughputMbps: metabolic.throughput_mbps || 0,
            lobes,
        })
    }

    /* ══════════════════════════════════════════════════════════════
       Focus Relay — The Global Focus Variable
       ══════════════════════════════════════════════════════════════
       Click a paper -> every module snaps to context.
       citadel_bridge.py broadcasts FocusSignal across the FastAPI bus.
    */

    /** Focus on a paper — InspectorPanel shows audit, MapPanel centers Atlas */
    async focusPaper(title: string, path: string, author?: string, methodology?: string) {
        this.setState({ focus: { type: 'paper', id: path, title, metadata: { author, methodology } } })
        try {
            await fetch('/api/bridge/focus/paper', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title, path, author, methodology }),
            })
        } catch { /* offline */ }
    }

    /** Focus on a concept — re-centers all semantic views */
    async focusConcept(concept: string) {
        this.setState({ focus: { type: 'concept', id: concept, title: concept } })
        try {
            await fetch('/api/bridge/focus/concept', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ concept }),
            })
        } catch { /* offline */ }
    }

    /** Focus on a dissertation chapter */
    async focusChapter(chapterNum: number, title = '') {
        this.setState({ focus: { type: 'chapter', id: `ch${chapterNum}`, title: title || `Chapter ${chapterNum}` } })
        try {
            await fetch('/api/bridge/focus/chapter', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ chapter: chapterNum, title }),
            })
        } catch { /* offline */ }
    }

    /** Focus on a dataset — stages it into the Live Swap */
    async focusDataset(name: string, path: string) {
        this.setState({ focus: { type: 'dataset', id: path, title: name } })
        try {
            await fetch('/api/bridge/stage', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, path }),
            })
        } catch { /* offline */ }
    }

    /* ══════════════════════════════════════════════════════════════
       Master Lifecycle — Ignition & Collapse
       ══════════════════════════════════════════════════════════════ */

    /** 10-point ignition: awakens all 131 modules in sequence */
    async ignite(): Promise<any> {
        this.setState({ boot: 'booting', bootProgress: 0, bootMessage: 'Initiating boot sequence...' })
        try {
            const res = await fetch('/api/master/ignite', { method: 'POST' })
            if (res.ok) {
                const result = await res.json()
                this.setState({
                    boot: 'ready',
                    bootProgress: 100,
                    bootMessage: `Boot complete: ${result.passed || 0}/${result.total || 10} checks passed`,
                })
                return result
            }
            this.setState({ boot: 'failed', bootMessage: 'Boot failed' })
            return null
        } catch {
            this.setState({ boot: 'failed', bootMessage: 'Boot failed: offline' })
            return null
        }
    }

    /**
     * Sovereign Collapse — the physical act of ending your session.
     * citadel_connectome_master compresses everything onto the Bolt,
     * M4 RAM is cleared, your 1TB soul lives only on the physical drive.
     */
    async collapse(): Promise<any> {
        try {
            const res = await fetch('/api/master/collapse', { method: 'POST' })
            if (res.ok) {
                this.stopPolling()
                this.setState({
                    ...DEFAULT_STATE,
                    boot: 'idle',
                    bootMessage: 'System collapsed. Bolt is sovereign.',
                })
                return await res.json()
            }
            return null
        } catch { return null }
    }

    /** Trigger dream synthesis */
    async dream(): Promise<any> {
        try {
            const res = await fetch('/api/master/dream', { method: 'POST' })
            return res.ok ? await res.json() : null
        } catch { return null }
    }

    /** Metabolize a thought through the full pipeline */
    async metabolize(thought: string): Promise<any> {
        try {
            const res = await fetch('/api/master/metabolize', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ thought }),
            })
            return res.ok ? await res.json() : null
        } catch { return null }
    }

    /** Deep-click a claim — full forensic audit */
    async deepClick(claim: string): Promise<any> {
        try {
            const res = await fetch('/api/master/deep-click', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ claim }),
            })
            return res.ok ? await res.json() : null
        } catch { return null }
    }

    /* ── Cockpit ─────────────────────────────────────────────── */

    /** Execute a cockpit command (// Plot residuals for Potter County) */
    async cockpitRun(command: string): Promise<any> {
        try {
            const res = await fetch('/api/bridge/run', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ command }),
            })
            return res.ok ? await res.json() : null
        } catch { return null }
    }

    /** Pipe Stata output -> Auto-Annotator -> Notion */
    async pipeStata(logPath: string, notionPage: string): Promise<any> {
        try {
            const res = await fetch('/api/bridge/pipe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ log_path: logPath, notion_page: notionPage }),
            })
            return res.ok ? await res.json() : null
        } catch { return null }
    }

    /* ── Self-Healing ────────────────────────────────────────── */

    /** Trigger self-heal on a broken path */
    async heal(path: string): Promise<any> {
        try {
            const res = await fetch('/api/monitor/heal', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ path }),
            })
            return res.ok ? await res.json() : null
        } catch { return null }
    }

    /** Get bridge status (focus + pipeline) */
    async getBridgeStatus(): Promise<any> {
        try {
            const res = await fetch('/api/bridge/status')
            return res.ok ? await res.json() : null
        } catch { return null }
    }
}

/* ─── Singleton Export ──────────────────────────────────────── */

export const citadelBus = new CitadelBus()

/* ─── React Hook ───────────────────────────────────────────── */

import { useEffect, useState } from 'react'

/** Hook to subscribe to the CitadelBus state from any component */
export function useCitadelState(): SpineState {
    const [state, setState] = useState<SpineState>(citadelBus.getState())

    useEffect(() => {
        const unsub = citadelBus.subscribe(setState)
        citadelBus.startPolling()
        return () => {
            unsub()
        }
    }, [])

    return state
}

export default citadelBus
