/**
 * useHardwareProfile — Hardware-Aware Layout Detection
 * ═══════════════════════════════════════════════════════
 * Detects display environment and returns layout hints:
 *   • screenClass: 'laptop' (≤1440px) | 'desktop' (>1440px)
 *   • gpuTier: 'integrated' | 'discrete'
 *   • batteryMode: true if on battery (saves power)
 *   • prefersReducedMotion: respects OS accessibility
 *   • override: user can force a profile via localStorage
 */
import { useState, useEffect, useCallback, useMemo } from 'react'

export type ScreenClass = 'laptop' | 'desktop'
export type GpuTier = 'integrated' | 'discrete'

export interface HardwareProfile {
    screenClass: ScreenClass
    screenWidth: number
    screenCount: number
    gpuTier: GpuTier
    batteryMode: boolean
    batteryLevel: number | null
    prefersReducedMotion: boolean
    isOverridden: boolean
}

const DESKTOP_BREAKPOINT = 1440

function detectGpuTier(): GpuTier {
    try {
        const canvas = document.createElement('canvas')
        const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl')
        if (!gl) return 'integrated'
        const ext = (gl as WebGLRenderingContext).getExtension('WEBGL_debug_renderer_info')
        if (!ext) return 'integrated'
        const renderer = (gl as WebGLRenderingContext).getParameter(ext.UNMASKED_RENDERER_WEBGL).toLowerCase()
        // M4 Pro/Max have discrete-class GPU; M2 base has integrated
        if (renderer.includes('m4') || renderer.includes('pro') || renderer.includes('max') ||
            renderer.includes('nvidia') || renderer.includes('radeon') || renderer.includes('discrete')) {
            return 'discrete'
        }
        return 'integrated'
    } catch {
        return 'integrated'
    }
}

function detectScreenCount(): number {
    // Best effort: compare screen.availWidth to innerWidth
    try {
        const totalAvail = window.screen.availWidth
        const singleScreen = window.innerWidth
        if (totalAvail > singleScreen * 2.5) return 3
        if (totalAvail > singleScreen * 1.5) return 2
        return 1
    } catch {
        return 1
    }
}

function loadOverride(): ScreenClass | null {
    try {
        const v = localStorage.getItem('edith_hw_override')
        if (v === 'laptop' || v === 'desktop') return v
        return null
    } catch {
        return null
    }
}

export function useHardwareProfile(): HardwareProfile & {
    setOverride: (sc: ScreenClass | null) => void
} {
    const [screenWidth, setScreenWidth] = useState(window.innerWidth)
    const [batteryMode, setBatteryMode] = useState(false)
    const [batteryLevel, setBatteryLevel] = useState<number | null>(null)
    const [override, setOverrideState] = useState<ScreenClass | null>(loadOverride)

    // Responsive tracking
    useEffect(() => {
        const onResize = () => setScreenWidth(window.innerWidth)
        window.addEventListener('resize', onResize)
        return () => window.removeEventListener('resize', onResize)
    }, [])

    // Battery API
    useEffect(() => {
        let mounted = true
        const checkBattery = async () => {
            try {
                const nav = navigator as any
                if (nav.getBattery) {
                    const batt = await nav.getBattery()
                    if (mounted) {
                        setBatteryMode(!batt.charging)
                        setBatteryLevel(batt.level)
                        batt.addEventListener('chargingchange', () => setBatteryMode(!batt.charging))
                        batt.addEventListener('levelchange', () => setBatteryLevel(batt.level))
                    }
                }
            } catch { /* Battery API not available */ }
        }
        checkBattery()
        return () => { mounted = false }
    }, [])

    const prefersReducedMotion = useMemo(() => {
        try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false }
    }, [])

    const gpuTier = useMemo(() => detectGpuTier(), [])
    const screenCount = useMemo(() => detectScreenCount(), [])

    const screenClass: ScreenClass = override || (screenWidth > DESKTOP_BREAKPOINT ? 'desktop' : 'laptop')

    const setOverride = useCallback((sc: ScreenClass | null) => {
        setOverrideState(sc)
        try {
            if (sc) localStorage.setItem('edith_hw_override', sc)
            else localStorage.removeItem('edith_hw_override')
        } catch { /* offline fallback */ }
    }, [])

    return {
        screenClass,
        screenWidth,
        screenCount,
        gpuTier,
        batteryMode,
        batteryLevel,
        prefersReducedMotion,
        isOverridden: override !== null,
        setOverride,
    }
}
