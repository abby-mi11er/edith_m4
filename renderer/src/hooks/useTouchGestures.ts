/**
 * useTouchGestures — Touch Monitor Interaction Layer
 * ════════════════════════════════════════════════════
 * Master hook for multi-touch, drag-drop, long-press, flick,
 * and swipe-dismiss gestures. Built on top of Pointer Events
 * for cross-device compatibility (touch + trackpad + mouse).
 *
 * All hooks use useSpringPhysics for inertial feel and
 * useHapticFeedback from useGestureEngine for tactile pulse.
 */
import { useState, useEffect, useCallback, useRef } from 'react'
import { useHapticFeedback } from './useGestureEngine'

/* ── Types ─────────────────────────────────────────────── */

export interface DragState {
    isDragging: boolean
    startX: number
    startY: number
    currentX: number
    currentY: number
    dx: number
    dy: number
    pointerId: number | null
}

export interface FlickResult {
    direction: 'left' | 'right' | 'up' | 'down'
    velocity: number
}

export interface PinchState {
    isPinching: boolean
    distance: number
    centerX: number
    centerY: number
}

/* ── useDragDrop ───────────────────────────────────────── */
/**
 * Drag an element and detect drop zones.
 * Returns handlers to attach to the draggable element.
 */
export function useDragDrop(onDrop?: (dx: number, dy: number, data?: any) => void) {
    const [drag, setDrag] = useState<DragState>({
        isDragging: false, startX: 0, startY: 0,
        currentX: 0, currentY: 0, dx: 0, dy: 0, pointerId: null,
    })
    const haptic = useHapticFeedback()
    const dataRef = useRef<any>(null)

    const onPointerDown = useCallback((e: React.PointerEvent, data?: any) => {
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId)
        dataRef.current = data
        setDrag({
            isDragging: true,
            startX: e.clientX, startY: e.clientY,
            currentX: e.clientX, currentY: e.clientY,
            dx: 0, dy: 0, pointerId: e.pointerId,
        })
        haptic.trigger('light')
    }, [haptic])

    const onPointerMove = useCallback((e: React.PointerEvent) => {
        setDrag(prev => {
            if (!prev.isDragging) return prev
            return {
                ...prev,
                currentX: e.clientX, currentY: e.clientY,
                dx: e.clientX - prev.startX,
                dy: e.clientY - prev.startY,
            }
        })
    }, [])

    const onPointerUp = useCallback((e: React.PointerEvent) => {
        setDrag(prev => {
            if (prev.isDragging) {
                haptic.trigger('medium')
                onDrop?.(prev.dx, prev.dy, dataRef.current)
            }
            return {
                isDragging: false, startX: 0, startY: 0,
                currentX: 0, currentY: 0, dx: 0, dy: 0, pointerId: null,
            }
        })
    }, [onDrop, haptic])

    return { drag, onPointerDown, onPointerMove, onPointerUp }
}

/* ── useLongPress ──────────────────────────────────────── */
/**
 * Detect long-press (tap and hold) on an element.
 * Fires callback after `ms` milliseconds of sustained contact.
 */
export function useLongPress(
    onLongPress: (e: React.PointerEvent) => void,
    ms = 500,
) {
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const [pressing, setPressing] = useState(false)
    const haptic = useHapticFeedback()

    const onPointerDown = useCallback((e: React.PointerEvent) => {
        setPressing(true)
        timerRef.current = setTimeout(() => {
            haptic.trigger('heavy')
            onLongPress(e)
        }, ms)
    }, [onLongPress, ms, haptic])

    const cancel = useCallback(() => {
        setPressing(false)
        if (timerRef.current) {
            clearTimeout(timerRef.current)
            timerRef.current = null
        }
    }, [])

    const onPointerUp = cancel
    const onPointerLeave = cancel

    useEffect(() => {
        return () => { if (timerRef.current) clearTimeout(timerRef.current) }
    }, [])

    return { pressing, onPointerDown, onPointerUp, onPointerLeave }
}

/* ── useMultiTouch ─────────────────────────────────────── */
/**
 * Detect two-finger pinch/spread gestures.
 * Uses touch events (not pointer events) for multi-point tracking.
 */
export function useMultiTouch(
    onPinch?: (state: PinchState) => void,
    onPinchEnd?: (state: PinchState) => void,
) {
    const [pinch, setPinch] = useState<PinchState>({
        isPinching: false, distance: 0, centerX: 0, centerY: 0,
    })
    const haptic = useHapticFeedback()
    const initialDistRef = useRef(0)

    const calcDistance = (t1: { clientX: number; clientY: number }, t2: { clientX: number; clientY: number }) =>
        Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY)

    const onTouchStart = useCallback((e: React.TouchEvent) => {
        if (e.touches.length === 2) {
            const d = calcDistance(e.touches[0], e.touches[1])
            initialDistRef.current = d
            const cx = (e.touches[0].clientX + e.touches[1].clientX) / 2
            const cy = (e.touches[0].clientY + e.touches[1].clientY) / 2
            const state = { isPinching: true, distance: d, centerX: cx, centerY: cy }
            setPinch(state)
            haptic.trigger('light')
        }
    }, [haptic])

    const onTouchMove = useCallback((e: React.TouchEvent) => {
        if (e.touches.length === 2) {
            const d = calcDistance(e.touches[0], e.touches[1])
            const cx = (e.touches[0].clientX + e.touches[1].clientX) / 2
            const cy = (e.touches[0].clientY + e.touches[1].clientY) / 2
            const state = { isPinching: true, distance: d, centerX: cx, centerY: cy }
            setPinch(state)
            onPinch?.(state)
        }
    }, [onPinch])

    const onTouchEnd = useCallback(() => {
        if (pinch.isPinching) {
            haptic.trigger('medium')
            onPinchEnd?.(pinch)
        }
        setPinch({ isPinching: false, distance: 0, centerX: 0, centerY: 0 })
    }, [pinch, onPinchEnd, haptic])

    return { pinch, onTouchStart, onTouchMove, onTouchEnd }
}

/* ── useFlick ──────────────────────────────────────────── */
/**
 * Detect fast swipe (flick) gesture with velocity threshold.
 * Returns direction and velocity on flick.
 */
export function useFlick(
    onFlick: (result: FlickResult) => void,
    velocityThreshold = 0.5,
) {
    const startRef = useRef({ x: 0, y: 0, t: 0 })
    const haptic = useHapticFeedback()

    const onPointerDown = useCallback((e: React.PointerEvent) => {
        startRef.current = { x: e.clientX, y: e.clientY, t: performance.now() }
    }, [])

    const onPointerUp = useCallback((e: React.PointerEvent) => {
        const { x, y, t } = startRef.current
        const dt = Math.max(1, performance.now() - t)
        const dx = e.clientX - x
        const dy = e.clientY - y
        const vx = Math.abs(dx) / dt
        const vy = Math.abs(dy) / dt

        const isHorizontal = Math.abs(dx) > Math.abs(dy)
        const velocity = isHorizontal ? vx : vy

        if (velocity > velocityThreshold) {
            const direction: FlickResult['direction'] = isHorizontal
                ? (dx > 0 ? 'right' : 'left')
                : (dy > 0 ? 'down' : 'up')
            haptic.trigger('medium')
            onFlick({ direction, velocity })
        }
    }, [onFlick, velocityThreshold, haptic])

    return { onPointerDown, onPointerUp }
}

/* ── useSwipeDismiss ───────────────────────────────────── */
/**
 * Swipe-left to dismiss, swipe-right to accept.
 * Returns transform offset for animation.
 */
export function useSwipeDismiss(
    onDismiss?: () => void,
    onAccept?: () => void,
    threshold = 100,
) {
    const [offset, setOffset] = useState(0)
    const [swiping, setSwiping] = useState(false)
    const startRef = useRef(0)
    const haptic = useHapticFeedback()

    const onPointerDown = useCallback((e: React.PointerEvent) => {
        startRef.current = e.clientX
        setSwiping(true)
    }, [])

    const onPointerMove = useCallback((e: React.PointerEvent) => {
        if (!swiping) return
        setOffset(e.clientX - startRef.current)
    }, [swiping])

    const onPointerUp = useCallback(() => {
        if (offset < -threshold) {
            haptic.trigger('medium')
            onDismiss?.()
        } else if (offset > threshold) {
            haptic.trigger('medium')
            onAccept?.()
        }
        setOffset(0)
        setSwiping(false)
    }, [offset, threshold, onDismiss, onAccept, haptic])

    return { offset, swiping, onPointerDown, onPointerMove, onPointerUp }
}

/* ── useDoubleTap ──────────────────────────────────────── */
/**
 * Detect double-tap gesture (300ms window).
 */
export function useDoubleTap(onDoubleTap: () => void, delayMs = 300) {
    const lastTapRef = useRef(0)
    const haptic = useHapticFeedback()

    const onPointerDown = useCallback(() => {
        const now = Date.now()
        if (now - lastTapRef.current < delayMs) {
            haptic.trigger('heavy')
            onDoubleTap()
            lastTapRef.current = 0
        } else {
            lastTapRef.current = now
        }
    }, [onDoubleTap, delayMs, haptic])

    return { onPointerDown }
}

/* ── useFourFingerSwipe ────────────────────────────────── */
/**
 * Detect four-finger vertical swipe for mode switching.
 * Attaches to window-level touch events.
 */
export function useFourFingerSwipe(onSwipeUp?: () => void, onSwipeDown?: () => void) {
    const startYRef = useRef(0)
    const haptic = useHapticFeedback()
    const throttleRef = useRef(0)

    useEffect(() => {
        const onTouchStart = (e: TouchEvent) => {
            if (e.touches.length >= 4) {
                startYRef.current = e.touches[0].clientY
            }
        }

        const onTouchEnd = (e: TouchEvent) => {
            if (startYRef.current === 0) return
            const now = Date.now()
            if (now - throttleRef.current < 500) return

            // Use changedTouches for the lift-off position
            if (e.changedTouches.length > 0) {
                const dy = e.changedTouches[0].clientY - startYRef.current
                if (Math.abs(dy) > 80) {
                    throttleRef.current = now
                    haptic.trigger('heavy')
                    if (dy < 0) onSwipeUp?.()
                    else onSwipeDown?.()
                }
            }
            startYRef.current = 0
        }

        window.addEventListener('touchstart', onTouchStart, { passive: true })
        window.addEventListener('touchend', onTouchEnd, { passive: true })
        return () => {
            window.removeEventListener('touchstart', onTouchStart)
            window.removeEventListener('touchend', onTouchEnd)
        }
    }, [onSwipeUp, onSwipeDown, haptic])
}
