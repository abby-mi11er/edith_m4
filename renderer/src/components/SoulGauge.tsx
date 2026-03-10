/**
 * Soul Gauge — Permanent Bolt Drive Health Indicator
 * ═══════════════════════════════════════════════════
 * Breathing glow at bottom of screen. Reports Bolt SSD throughput,
 * free space, and connection health. Click to expand full stats.
 */
import { useState, useEffect, useCallback } from 'react'
import { useDoubleTap } from '../hooks/useTouchGestures'
import { useHapticFeedback } from '../hooks/useGestureEngine'

interface BoltStatus {
    connected: boolean
    throughputMbps: number
    freeGb: number
    totalGb: number
    health: string
}

export default function SoulGauge() {
    const [bolt, setBolt] = useState<BoltStatus>({
        connected: false, throughputMbps: 0, freeGb: 0, totalGb: 1, health: 'unknown',
    })
    const [expanded, setExpanded] = useState(false)
    const [verifying, setVerifying] = useState(false)
    const [verifyResult, setVerifyResult] = useState<'idle' | 'success' | 'fail'>('idle')
    const haptic = useHapticFeedback()

    // §TOUCH-9: Double-tap to verify soul
    const verifySoul = useCallback(async () => {
        setVerifying(true)
        setVerifyResult('idle')
        try {
            const res = await fetch('/api/security/soul/verify')
            const data = await res.json()
            const ok = data?.verified || data?.status === 'verified'
            setVerifyResult(ok ? 'success' : 'fail')
            haptic.trigger(ok ? 'medium' : 'heavy')
        } catch {
            setVerifyResult('fail')
            haptic.trigger('heavy')
        } finally {
            setVerifying(false)
            setTimeout(() => setVerifyResult('idle'), 2000)
        }
    }, [haptic])

    const doubleTap = useDoubleTap(verifySoul)

    useEffect(() => {
        const poll = async () => {
            try {
                const res = await fetch('/api/hud/snapshot')
                if (!res.ok) return
                const snap = await res.json()
                setBolt({
                    connected: !!snap.bolt?.total_gb,
                    throughputMbps: snap.metabolic_stream?.throughput_mbps || 0,
                    freeGb: snap.bolt?.free_gb || 0,
                    totalGb: snap.bolt?.total_gb || 1,
                    health: snap.bolt?.health || 'unknown',
                })
            } catch { /* offline */ }
        }
        poll()
        const iv = setInterval(poll, 30000)
        return () => clearInterval(iv)
    }, [])

    const usedPct = bolt.totalGb > 0 ? ((bolt.totalGb - bolt.freeGb) / bolt.totalGb) * 100 : 0
    const breathRate = bolt.connected
        ? bolt.throughputMbps > 1000 ? '1.2s' : bolt.throughputMbps > 100 ? '2s' : '3s'
        : '0s'
    const glowColor = !bolt.connected ? 'var(--soul-disconnected, #555)'
        : bolt.throughputMbps > 500 ? 'var(--soul-flow, #22c55e)'
            : bolt.throughputMbps > 50 ? 'var(--soul-idle, #7ec8e3)'
                : 'var(--soul-slow, #f59e0b)'

    return (
        <div className={`soul-gauge ${expanded ? 'soul-gauge--expanded' : ''} ${verifying ? 'soul-gauge--verifying' : ''} ${verifyResult !== 'idle' ? `soul-gauge--${verifyResult}` : ''}`}
            onClick={() => setExpanded(!expanded)}
            onPointerDown={doubleTap.onPointerDown}
            role="status" aria-label="Bolt Drive Health (double-tap to verify)">

            {/* Breathing bar */}
            <div className="soul-gauge__bar" style={{
                background: glowColor,
                animationDuration: breathRate,
            }}>
                <div className="soul-gauge__fill" style={{ width: `${usedPct}%` }} />
            </div>

            {/* Collapsed: single line */}
            {!expanded && (
                <div className="soul-gauge__mini">
                    <span className="soul-gauge__dot" style={{ background: glowColor }} />
                    <span className="soul-gauge__label">
                        {bolt.connected
                            ? ` ${bolt.throughputMbps.toFixed(0)} MB/s · ${bolt.freeGb.toFixed(0)}GB free`
                            : '○ Bolt Offline'}
                    </span>
                </div>
            )}

            {/* Expanded: full stats */}
            {expanded && (
                <div className="soul-gauge__detail">
                    <div className="soul-gauge__row">
                        <span>Throughput</span>
                        <strong>{bolt.throughputMbps.toFixed(0)} MB/s</strong>
                    </div>
                    <div className="soul-gauge__row">
                        <span>Storage</span>
                        <strong>{(bolt.totalGb - bolt.freeGb).toFixed(1)} / {bolt.totalGb.toFixed(0)} GB</strong>
                    </div>
                    <div className="soul-gauge__row">
                        <span>Health</span>
                        <strong style={{ color: bolt.health === 'excellent' ? '#22c55e' : '#f59e0b' }}>
                            {bolt.health}
                        </strong>
                    </div>
                    <div className="soul-gauge__row">
                        <span>Connection</span>
                        <strong>{bolt.connected ? 'Thunderbolt 4' : 'Disconnected'}</strong>
                    </div>
                </div>
            )}
        </div>
    )
}
