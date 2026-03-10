/**
 * useSpringPhysics — Biological-Speed Spring Animation System
 * ════════════════════════════════════════════════════════════════
 * Drives the "living organism" feel of the UI. Uses spring dynamics
 * with configurable tension, friction, and mass.
 */
import { useState, useEffect, useRef, useCallback } from 'react'

export interface SpringConfig {
    tension: number   // stiffness (default: 170)
    friction: number  // damping (default: 26)
    mass: number      // weight (default: 1)
    precision: number // stop threshold (default: 0.01)
}

const DEFAULT_CONFIG: SpringConfig = {
    tension: 170,
    friction: 26,
    mass: 1,
    precision: 0.01,
}

export const SPRING_PRESETS = {
    gentle: { tension: 120, friction: 14, mass: 1, precision: 0.01 },
    default: DEFAULT_CONFIG,
    wobbly: { tension: 180, friction: 12, mass: 1, precision: 0.01 },
    stiff: { tension: 210, friction: 20, mass: 1, precision: 0.01 },
    slow: { tension: 100, friction: 30, mass: 1.5, precision: 0.01 },
    bloom: { tension: 250, friction: 18, mass: 0.8, precision: 0.01 },
    snap: { tension: 350, friction: 35, mass: 0.5, precision: 0.01 },
} as const

/**
 * useSpring — animates a single value using spring dynamics
 * Returns the current animated value and velocity
 */
export function useSpring(
    target: number,
    config: Partial<SpringConfig> = {},
): { value: number; velocity: number; isAnimating: boolean } {
    const cfg = { ...DEFAULT_CONFIG, ...config }
    const [value, setValue] = useState(target)
    const [velocity, setVelocity] = useState(0)
    const [isAnimating, setIsAnimating] = useState(false)
    const rafRef = useRef<number>(0)
    const stateRef = useRef({ value: target, velocity: 0 })

    useEffect(() => {
        let active = true
        setIsAnimating(true)

        const step = () => {
            if (!active) return
            const s = stateRef.current
            const force = -cfg.tension * (s.value - target)
            const damping = -cfg.friction * s.velocity
            const accel = (force + damping) / cfg.mass

            const newVel = s.velocity + accel * (1 / 60)
            const newVal = s.value + newVel * (1 / 60)

            stateRef.current = { value: newVal, velocity: newVel }
            setValue(newVal)
            setVelocity(newVel)

            if (Math.abs(newVal - target) < cfg.precision && Math.abs(newVel) < cfg.precision) {
                stateRef.current = { value: target, velocity: 0 }
                setValue(target)
                setVelocity(0)
                setIsAnimating(false)
                return
            }

            rafRef.current = requestAnimationFrame(step)
        }

        rafRef.current = requestAnimationFrame(step)
        return () => { active = false; cancelAnimationFrame(rafRef.current) }
    }, [target, cfg.tension, cfg.friction, cfg.mass, cfg.precision])

    return { value, velocity, isAnimating }
}

/**
 * useInertia — decaying momentum (for Atlas flick navigation)
 */
export function useInertia(
    initialVelocity: number,
    friction = 0.95,
): { position: number; velocity: number; push: (v: number) => void } {
    const [position, setPosition] = useState(0)
    const [velocity, setVelocity] = useState(initialVelocity)
    const rafRef = useRef<number>(0)
    const stateRef = useRef({ pos: 0, vel: initialVelocity })

    const push = useCallback((v: number) => {
        stateRef.current.vel += v
    }, [])

    useEffect(() => {
        let active = true
        const tick = () => {
            if (!active) return
            const s = stateRef.current
            s.vel *= friction
            s.pos += s.vel

            if (Math.abs(s.vel) < 0.01) s.vel = 0

            setPosition(s.pos)
            setVelocity(s.vel)
            rafRef.current = requestAnimationFrame(tick)
        }
        rafRef.current = requestAnimationFrame(tick)
        return () => { active = false; cancelAnimationFrame(rafRef.current) }
    }, [friction])

    return { position, velocity, push }
}

/**
 * useSpringXY — 2D spring for panning animations
 */
export function useSpringXY(
    targetX: number,
    targetY: number,
    config: Partial<SpringConfig> = {},
) {
    const x = useSpring(targetX, config)
    const y = useSpring(targetY, config)
    return {
        x: x.value,
        y: y.value,
        vx: x.velocity,
        vy: y.velocity,
        isAnimating: x.isAnimating || y.isAnimating,
    }
}
