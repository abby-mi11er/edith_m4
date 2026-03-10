/**
 * Per-Panel Improvement Hooks
 * ═══════════════════════════════════════
 * Reusable hooks that add common features
 * across all 21 panels:
 * - Auto-refresh polling
 * - Keyboard shortcuts (panel-level)
 * - Data export
 * - Search within panel
 * - Loading + error state management
 */
import { useState, useEffect, useCallback, useRef } from 'react'
import telemetry from '../lib/telemetry'

// ═══════════════════════════════════════════════
// § 1. Auto-Refresh Polling Hook
// ═══════════════════════════════════════════════

/** Polls an endpoint at a given interval, with pause/resume */
export function usePolling<T>(
    endpoint: string,
    intervalMs: number = 5000,
    options?: { enabled?: boolean; onError?: (err: Error) => void }
) {
    const [data, setData] = useState<T | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [lastUpdate, setLastUpdate] = useState(0)
    const enabled = options?.enabled ?? true

    const refresh = useCallback(async () => {
        try {
            const res = await fetch(endpoint)
            if (res.ok) {
                const json = await res.json()
                setData(json)
                setLastUpdate(Date.now())
                setError(null)
            } else {
                setError(`${endpoint} returned ${res.status}`)
            }
        } catch (err: any) {
            setError(err.message)
            options?.onError?.(err)
        } finally {
            setLoading(false)
        }
    }, [endpoint])

    useEffect(() => {
        if (!enabled) return
        refresh()
        const iv = setInterval(refresh, intervalMs)
        return () => clearInterval(iv)
    }, [enabled, refresh, intervalMs])

    return { data, loading, error, lastUpdate, refresh }
}


// ═══════════════════════════════════════════════
// § 2. Panel Keyboard Shortcuts Hook
// ═══════════════════════════════════════════════

interface PanelShortcut {
    key: string
    ctrl?: boolean
    shift?: boolean
    meta?: boolean
    action: () => void
    label: string
}

/** Register keyboard shortcuts scoped to while a panel is visible */
export function usePanelShortcuts(panelName: string, shortcuts: PanelShortcut[]) {
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            for (const s of shortcuts) {
                const keyMatch = e.key.toLowerCase() === s.key.toLowerCase()
                const ctrlMatch = s.ctrl ? (e.ctrlKey || e.metaKey) : true
                const shiftMatch = s.shift ? e.shiftKey : true
                const metaMatch = s.meta ? e.metaKey : true

                if (keyMatch && ctrlMatch && shiftMatch && metaMatch) {
                    e.preventDefault()
                    s.action()
                    telemetry.trackAction(`shortcut:${s.key}`, panelName)
                    break
                }
            }
        }
        window.addEventListener('keydown', handler)
        return () => window.removeEventListener('keydown', handler)
    }, [panelName, shortcuts])
}


// ═══════════════════════════════════════════════
// § 3. Data Export Hook
// ═══════════════════════════════════════════════

export function useExport() {
    const exportJSON = useCallback((data: any, filename: string) => {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = filename.endsWith('.json') ? filename : `${filename}.json`
        a.click()
        URL.revokeObjectURL(url)
    }, [])

    const exportCSV = useCallback((rows: Record<string, any>[], filename: string) => {
        if (rows.length === 0) return
        const headers = Object.keys(rows[0])
        const csv = [
            headers.join(','),
            ...rows.map(r => headers.map(h => JSON.stringify(r[h] ?? '')).join(',')),
        ].join('\n')
        const blob = new Blob([csv], { type: 'text/csv' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
        a.click()
        URL.revokeObjectURL(url)
    }, [])

    const exportMarkdown = useCallback((content: string, filename: string) => {
        const blob = new Blob([content], { type: 'text/markdown' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = filename.endsWith('.md') ? filename : `${filename}.md`
        a.click()
        URL.revokeObjectURL(url)
    }, [])

    return { exportJSON, exportCSV, exportMarkdown }
}


// ═══════════════════════════════════════════════
// § 4. Search Within Panel Hook
// ═══════════════════════════════════════════════

/** Local search/filter for panel data with debounce */
export function usePanelSearch<T>(
    items: T[],
    searchFields: (keyof T)[],
    debounceMs: number = 200,
) {
    const [query, setQuery] = useState('')
    const [filtered, setFiltered] = useState<T[]>(items)
    const timeoutRef = useRef<number>(0)

    useEffect(() => {
        if (!query.trim()) {
            setFiltered(items)
            return
        }
        if (timeoutRef.current) clearTimeout(timeoutRef.current)
        timeoutRef.current = window.setTimeout(() => {
            const q = query.toLowerCase()
            setFiltered(
                items.filter(item =>
                    searchFields.some(field => {
                        const val = item[field]
                        return typeof val === 'string' && val.toLowerCase().includes(q)
                    })
                )
            )
        }, debounceMs)
        return () => { if (timeoutRef.current) clearTimeout(timeoutRef.current) }
    }, [query, items, searchFields, debounceMs])

    return { query, setQuery, filtered, resultCount: filtered.length }
}


// ═══════════════════════════════════════════════
// § 5. Loading + Error State Manager
// ═══════════════════════════════════════════════

export function useApiAction<T = any>() {
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [result, setResult] = useState<T | null>(null)
    const [successFlash, setSuccessFlash] = useState(false)

    const execute = useCallback(async (
        endpoint: string,
        options?: RequestInit,
    ): Promise<T | null> => {
        setLoading(true)
        setError(null)
        setSuccessFlash(false)
        try {
            const res = await fetch(endpoint, options)
            if (!res.ok) {
                setError(`Request failed (${res.status})`)
                return null
            }
            const data = await res.json()
            setResult(data)
            setSuccessFlash(true)
            setTimeout(() => setSuccessFlash(false), 600)
            return data
        } catch (err: any) {
            setError(err.message || 'Request failed')
            return null
        } finally {
            setLoading(false)
        }
    }, [])

    return { loading, error, result, successFlash, execute }
}


// ═══════════════════════════════════════════════
// § 6. Panel Visit Tracker
// ═══════════════════════════════════════════════

/** Track when a panel becomes visible */
export function usePanelTracker(panelName: string) {
    useEffect(() => {
        const start = performance.now()
        telemetry.trackPanelVisit(panelName)
        return () => {
            const duration = performance.now() - start
            telemetry.trackPerformance(panelName, Math.round(duration))
        }
    }, [panelName])
}
