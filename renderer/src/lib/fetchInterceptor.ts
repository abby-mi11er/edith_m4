/**
 * Global fetch interceptor for E.D.I.T.H.
 *
 * Wraps window.fetch to automatically:
 * 1. Inject JWT Authorization header on /api/* calls
 * 2. Retry failed requests (server errors only) with exponential backoff
 * 3. Deduplicate identical GET requests within a 200ms window
 * 4. Cache GET responses with per-endpoint TTLs
 *
 * Install once in App.tsx: import './lib/fetchInterceptor'
 */

import { getCached, setCache } from './fetchCache'

const _originalFetch = window.fetch.bind(window)
const _inflight = new Map<string, Promise<Response>>()
const DEDUP_MS = 200
const MAX_RETRIES = 1
const RETRY_DELAY_MS = 500

// Endpoints that should NOT be cached (dynamic/streaming)
const NO_CACHE = ['/chat/stream', '/api/auth/', '/api/index/run']

window.fetch = async function interceptedFetch(
    input: RequestInfo | URL,
    init?: RequestInit,
): Promise<Response> {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const method = (init?.method || 'GET').toUpperCase()
    const isApi = url.startsWith('/api/') || url.startsWith('/chat/')

    // 1. Inject auth header on API calls (skip if already has Authorization)
    if (isApi) {
        const token = localStorage.getItem('edith_token')
        if (token) {
            const headers = new Headers(init?.headers || {})
            if (!headers.has('Authorization')) {
                headers.set('Authorization', `Bearer ${token}`)
            }
            init = { ...init, headers }
        }
    }

    // 2. Check cache for GET requests (skip streaming/auth endpoints)
    const shouldCache = method === 'GET' && isApi && !NO_CACHE.some(p => url.includes(p))
    if (shouldCache) {
        const cached = getCached<string>(url)
        if (cached) {
            return new Response(cached, {
                status: 200,
                headers: { 'Content-Type': 'application/json', 'X-Cache': 'HIT' },
            })
        }
    }

    // 3. Dedup identical GET requests within window
    const dedupeKey = `${method}:${url}`
    if (method === 'GET' && isApi && _inflight.has(dedupeKey)) {
        return _inflight.get(dedupeKey)!.then(r => r.clone())
    }

    // 4. Fetch with retry
    const doFetch = async (attempt: number): Promise<Response> => {
        try {
            const resp = await _originalFetch(input, init)
            // Retry on 5xx server errors (not on client errors or stream responses)
            if (resp.status >= 500 && attempt < MAX_RETRIES && method === 'GET') {
                await new Promise(r => setTimeout(r, RETRY_DELAY_MS * Math.pow(2, attempt)))
                return doFetch(attempt + 1)
            }
            // Cache successful GET responses
            if (shouldCache && resp.ok) {
                const clone = resp.clone()
                clone.text().then(body => setCache(url, body)).catch(() => {/* ignore */ })
            }
            return resp
        } catch (err) {
            if (attempt < MAX_RETRIES && method === 'GET') {
                await new Promise(r => setTimeout(r, RETRY_DELAY_MS * Math.pow(2, attempt)))
                return doFetch(attempt + 1)
            }
            throw err
        }
    }

    const promise = doFetch(0)

    // Register for dedup
    if (method === 'GET' && isApi) {
        _inflight.set(dedupeKey, promise)
        promise.finally(() => {
            setTimeout(() => _inflight.delete(dedupeKey), DEDUP_MS)
        })
    }

    return promise
}
