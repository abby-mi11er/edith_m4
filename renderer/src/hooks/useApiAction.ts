/**
 * useApiAction — Standardized API call hook for all panels
 * 
 * Provides: loading state, error toasts, abort on unmount, typed responses.
 * Replaces all ad-hoc fetch().then().catch() patterns.
 */
import { useState, useCallback, useRef, useEffect } from 'react'

export interface ApiState<T = any> {
    data: T | null
    loading: boolean
    error: string | null
    endpoint: string | null
}

interface UseApiActionOptions {
    /** Show toast notification on error (default: true) */
    showErrorToast?: boolean
    /** Show toast notification on success (default: false) */
    showSuccessToast?: boolean
    /** Require confirmation dialog before executing (for destructive actions) */
    confirmMessage?: string
}

const INITIAL_STATE: ApiState = { data: null, loading: false, error: null, endpoint: null }

/**
 * Emit a toast event that ToastProvider will pick up
 */
function emitToast(type: 'error' | 'success' | 'info', message: string) {
    window.dispatchEvent(new CustomEvent('edith-toast', {
        detail: { type, message, id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }
    }))
}

export function useApiAction<T = any>(options: UseApiActionOptions = {}) {
    const { showErrorToast = true, showSuccessToast = false, confirmMessage } = options
    const [state, setState] = useState<ApiState<T>>(INITIAL_STATE)
    const abortRef = useRef<AbortController | null>(null)

    // Abort in-flight requests on unmount
    useEffect(() => {
        return () => { abortRef.current?.abort() }
    }, [])

    const execute = useCallback(async (
        endpoint: string,
        methodOrBody?: 'GET' | 'POST' | 'PUT' | 'DELETE' | Record<string, any>,
        body?: Record<string, any>
    ): Promise<T | null> => {
        // Destructive action confirmation
        if (confirmMessage && !window.confirm(confirmMessage)) return null

        // Determine method and body
        let method = 'POST'
        let requestBody = body
        if (typeof methodOrBody === 'string') {
            method = methodOrBody
        } else if (methodOrBody && typeof methodOrBody === 'object') {
            requestBody = methodOrBody
        }

        // Abort previous request
        abortRef.current?.abort()
        const controller = new AbortController()
        abortRef.current = controller

        setState({ data: null, loading: true, error: null, endpoint })

        try {
            const opts: RequestInit = {
                method,
                signal: controller.signal,
                ...(method !== 'GET' && requestBody ? {
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(requestBody)
                } : {})
            }

            const res = await fetch(endpoint, opts)
            if (!res.ok) {
                const errText = await res.text().catch(() => res.statusText)
                throw new Error(`${res.status}: ${errText.slice(0, 200)}`)
            }

            const data = await res.json() as T
            setState({ data, loading: false, error: null, endpoint })
            if (showSuccessToast) emitToast('success', `${endpoint.split('/').pop()} completed`)
            return data
        } catch (err: any) {
            if (err.name === 'AbortError') return null
            const msg = err.message || `${endpoint} failed`
            setState({ data: null, loading: false, error: msg, endpoint })
            if (showErrorToast) emitToast('error', msg)
            return null
        }
    }, [confirmMessage, showErrorToast, showSuccessToast])

    const reset = useCallback(() => setState(INITIAL_STATE), [])

    return { ...state, execute, reset, isIdle: !state.loading && !state.data && !state.error }
}

/**
 * usePolling — Configurable polling with cleanup
 */
export function usePolling(fn: () => void | Promise<void>, intervalMs: number, enabled = true) {
    useEffect(() => {
        if (!enabled) return
        fn() // Initial call
        const id = setInterval(fn, intervalMs)
        return () => clearInterval(id)
    }, [fn, intervalMs, enabled])
}

export { emitToast }
