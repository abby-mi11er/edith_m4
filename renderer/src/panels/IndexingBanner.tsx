import { useState, useEffect } from 'react'

interface IndexStatus {
    state: string
    total: number
    processed: number
    skipped: number
    new_count: number
    updated: number
    eta_seconds: number
    drive_available: boolean
}

export default function IndexingBanner() {
    const [status, setStatus] = useState<IndexStatus | null>(null)
    const [showReport, setShowReport] = useState(false)
    const [lastReport, setLastReport] = useState<IndexStatus | null>(null)

    useEffect(() => {
        let alive = true
        const poll = async () => {
            try {
                const res = await fetch('/api/index/status')
                if (res.ok && alive) {
                    const data = await res.json()
                    setStatus(data)
                    if (data.state === 'idle' && status?.state === 'running') {
                        setLastReport(data)
                        setShowReport(true)
                    }
                }
            } catch { /* backend not ready */ }
        }
        const timer = setInterval(poll, 10000)
        poll()
        return () => { alive = false; clearInterval(timer) }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const handlePause = async () => {
        await fetch('/api/index/pause', { method: 'POST' })
    }

    const handleResume = async () => {
        await fetch('/api/index/resume', { method: 'POST' })
    }

    if (!status) return null

    // "Drive disconnected" banner
    if (!status.drive_available) {
        return (
            <div className="indexing-banner drive-lost">
                <span className="banner-icon">!</span>
                <span className="banner-text">
                    Edith Drive unplugged — reconnect to continue. Chat history remains available.
                </span>
            </div>
        )
    }

    // "What changed?" report modal
    if (showReport && lastReport) {
        return (
            <div className="indexing-banner report">
                <span className="banner-icon">#</span>
                <span className="banner-text">
                    Indexing complete: {lastReport.new_count} new, {lastReport.updated} updated, {lastReport.skipped} skipped
                </span>
                <button onClick={() => setShowReport(false)} className="banner-btn">Dismiss</button>
            </div>
        )
    }

    // Active indexing progress
    if (status.state === 'running' || status.state === 'paused') {
        const pct = status.total > 0 ? Math.round((status.processed / status.total) * 100) : 0
        const eta = status.eta_seconds > 0 ? `~${Math.ceil(status.eta_seconds / 60)}m left` : ''

        return (
            <div className="indexing-banner active">
                <span className="banner-icon">{status.state === 'paused' ? '||' : '...'}</span>
                <div className="banner-progress-wrap">
                    <div className="banner-progress-bar">
                        <div className="banner-progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="banner-progress-text">
                        {status.state === 'paused' ? 'Paused' : 'Indexing'} — {status.processed}/{status.total} ({pct}%) {eta}
                    </span>
                </div>
                <div className="banner-actions">
                    {status.state === 'running' ? (
                        <button onClick={handlePause} className="banner-btn">Pause</button>
                    ) : (
                        <button onClick={handleResume} className="banner-btn">Resume</button>
                    )}
                </div>
            </div>
        )
    }

    return null
}
