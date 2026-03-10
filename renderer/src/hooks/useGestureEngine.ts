/**
 * useGestureEngine — Trackpad Gesture Detection
 * ═══════════════════════════════════════════════════
 * Galaxy Navigator: inertial pan, pinch-zoom LOD, force-click
 * Forensic Tactile: variable scrubbing, smart-crop
 * Advisory Control: persona cycling, hush gesture, breadcrumb backtrack
 */
import { useState, useEffect, useCallback, useRef } from 'react'
import type { WheelEvent as ReactWheelEvent } from 'react'

/* ── Types ────────────────────────────────────────── */
export interface InertialState {
    x: number
    y: number
    vx: number
    vy: number
    isDragging: boolean
}

export interface ZoomState {
    scale: number
    lodLevel: 'galaxy' | 'cluster' | 'star'
}

interface ZoomWheelLike {
    deltaY: number
    ctrlKey: boolean
    metaKey: boolean
    preventDefault: () => void
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

/* ── Inertial Pan (two-finger flick with momentum) ──── */
export function useInertialPan(friction = 0.95) {
    const [state, setState] = useState<InertialState>({ x: 0, y: 0, vx: 0, vy: 0, isDragging: false })
    const lastPos = useRef({ x: 0, y: 0, t: 0 })
    const rafRef = useRef<number>(0)

    const onWheel = useCallback((e: WheelEvent) => {
        if (e.ctrlKey) return // pinch-zoom, not pan
        e.preventDefault()
        const now = performance.now()
        const dt = Math.max(1, now - lastPos.current.t)
        const vx = -e.deltaX / dt * 16
        const vy = -e.deltaY / dt * 16
        lastPos.current = { x: e.deltaX, y: e.deltaY, t: now }

        setState(prev => ({
            ...prev,
            x: prev.x - e.deltaX,
            y: prev.y - e.deltaY,
            vx: vx * 0.3 + prev.vx * 0.7,
            vy: vy * 0.3 + prev.vy * 0.7,
            isDragging: true,
        }))
    }, [])

    // Momentum decay loop
    useEffect(() => {
        let running = true
        const tick = () => {
            if (!running) return
            setState(prev => {
                if (Math.abs(prev.vx) < 0.1 && Math.abs(prev.vy) < 0.1) {
                    return { ...prev, vx: 0, vy: 0, isDragging: false }
                }
                return {
                    ...prev,
                    x: prev.x + prev.vx,
                    y: prev.y + prev.vy,
                    vx: prev.vx * friction,
                    vy: prev.vy * friction,
                }
            })
            rafRef.current = requestAnimationFrame(tick)
        }
        rafRef.current = requestAnimationFrame(tick)
        return () => { running = false; cancelAnimationFrame(rafRef.current) }
    }, [friction])

    return { state, onWheel }
}

/* ── Pinch-to-Zoom with LOD ────────────────────────── */
export function usePinchZoom(minScale = 0.3, maxScale = 5) {
    const [zoom, setZoom] = useState<ZoomState>({ scale: 1, lodLevel: 'cluster' })

    const onWheel = useCallback((e: WheelEvent) => {
        if (!e.ctrlKey) return // only pinch gestures
        e.preventDefault()
        setZoom(prev => {
            const delta = -e.deltaY * 0.01
            const newScale = Math.max(minScale, Math.min(maxScale, prev.scale + delta))
            const lodLevel: ZoomState['lodLevel'] =
                newScale < 0.6 ? 'galaxy' :
                    newScale > 2.5 ? 'star' :
                        'cluster'
            return { scale: newScale, lodLevel }
        })
    }, [minScale, maxScale])

    return { zoom, onWheel, setZoom }
}

/* ── Force Click (webkit pressure detection) ──────── */
export function useForceClick(onForce: (e: MouseEvent) => void) {
    const handler = useCallback((e: any) => {
        // WebkitForce > 2 = force click (macOS)
        if (e.webkitForce && e.webkitForce > 2) {
            onForce(e)
        }
    }, [onForce])

    return { onMouseDown: handler }
}

/* ── Variable Scrubbing (two-finger vertical scroll on hover) */
export function useVariableScrub(
    initialValue: number,
    min: number,
    max: number,
    sensitivity = 0.5,
) {
    const [value, setValue] = useState(initialValue)
    const [scrubbing, setScrubbing] = useState(false)

    const onWheel = useCallback((e: WheelEvent) => {
        e.preventDefault()
        setScrubbing(true)
        setValue(prev => {
            const delta = -e.deltaY * sensitivity * 0.01
            return Math.max(min, Math.min(max, prev + delta))
        })
        // Auto-stop scrubbing after idle
        const timeout = setTimeout(() => setScrubbing(false), 300)
        return () => clearTimeout(timeout)
    }, [min, max, sensitivity])

    return { value, scrubbing, onWheel, setValue }
}

/* ── Gesture Shortcuts (mode-aware) ──────────────── */
export interface GestureAction {
    gesture: string
    action: string
    handler: () => void
}

export function useGestureShortcuts(mode: string, actions: GestureAction[]) {
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Three-finger swipe simulation via keyboard shortcuts
            if (e.altKey && e.key === 'ArrowLeft') {
                const a = actions.find(a => a.gesture === 'swipe-left')
                a?.handler()
            }
            if (e.altKey && e.key === 'ArrowRight') {
                const a = actions.find(a => a.gesture === 'swipe-right')
                a?.handler()
            }
            // "Hush" gesture: Ctrl+Space
            if (e.ctrlKey && e.key === ' ') {
                const a = actions.find(a => a.gesture === 'hush')
                a?.handler()
            }
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [mode, actions])
}

/* ── Trackpad Haptic Feedback (Taptic Engine) ──────── */
export function useHapticFeedback() {
    const lastPulseRef = useRef(0)
    const trigger = useCallback((intensity: 'light' | 'medium' | 'heavy' = 'medium') => {
        const now = performance.now()
        // Prevent haptic spam when a wheel/drag gesture emits many tiny ticks.
        if (now - lastPulseRef.current < 24) return
        lastPulseRef.current = now

        try {
            const desktopHaptic = window.edithDesktop?.haptic
            if (desktopHaptic) {
                const type = intensity === 'heavy' ? 'strong' : intensity
                void desktopHaptic(type)
                return
            }
            // Navigator vibrate API — approximation of haptics
            const ms = intensity === 'light' ? 10 : intensity === 'medium' ? 25 : 50
            navigator.vibrate?.(ms)
        } catch { /* not supported */ }
    }, [])

    return { trigger }
}

export interface TrackpadZoomOptions {
    storageKey: string
    min?: number
    max?: number
    step?: number
    wheelFactor?: number
    initial?: number
}

/**
 * Normalize pinch-to-zoom behavior across trackpads (ctrl/cmd + wheel).
 * Use this on scroll surfaces (chat, docs, tools) so pinch zoom feels consistent.
 */
export function useTrackpadZoom({
    storageKey,
    min = 0.8,
    max = 1.4,
    step = 0.05,
    wheelFactor = 0.0018,
    initial = 1,
}: TrackpadZoomOptions) {
    const haptic = useHapticFeedback()
    const [zoom, setZoom] = useState(() => {
        try {
            const raw = localStorage.getItem(storageKey)
            const parsed = raw ? Number(raw) : initial
            return Number.isFinite(parsed) ? clamp(parsed, min, max) : initial
        } catch {
            return initial
        }
    })
    const detentRef = useRef(Math.round((zoom - min) / step))

    useEffect(() => {
        try {
            localStorage.setItem(storageKey, zoom.toFixed(3))
        } catch { /* storage unavailable */ }
    }, [storageKey, zoom])

    const applyZoom = useCallback((nextZoom: number) => {
        setZoom(prev => {
            const target = clamp(nextZoom, min, max)
            const detent = Math.round((target - min) / step)
            if (detent !== detentRef.current) {
                detentRef.current = detent
                haptic.trigger('light')
            }
            return Number(target.toFixed(3))
        })
    }, [haptic, max, min, step])

    const onTrackpadWheel = useCallback((event: ReactWheelEvent | WheelEvent) => {
        const e = ('nativeEvent' in event ? event.nativeEvent : event) as ZoomWheelLike
        if (!(e.ctrlKey || e.metaKey)) return false
        e.preventDefault()
        setZoom(prev => {
            const target = clamp(prev - (e.deltaY * wheelFactor), min, max)
            const detent = Math.round((target - min) / step)
            if (detent !== detentRef.current) {
                detentRef.current = detent
                haptic.trigger('light')
            }
            return Number(target.toFixed(3))
        })
        return true
    }, [haptic, max, min, step, wheelFactor])

    const zoomIn = useCallback(() => applyZoom(zoom + step), [applyZoom, step, zoom])
    const zoomOut = useCallback(() => applyZoom(zoom - step), [applyZoom, step, zoom])
    const resetZoom = useCallback(() => applyZoom(initial), [applyZoom, initial])

    return {
        zoom,
        zoomPercent: Math.round(zoom * 100),
        setZoom,
        onTrackpadWheel,
        zoomIn,
        zoomOut,
        resetZoom,
    }
}
