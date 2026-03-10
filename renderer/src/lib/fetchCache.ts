/**
 * Frontend cache layer for E.D.I.T.H.
 *
 * Provides a TTL-based cache for API responses to reduce redundant
 * backend calls. Used by the fetch interceptor for GET requests.
 *
 * Default TTL: 30 seconds (configurable per-endpoint)
 */

interface CacheEntry<T = unknown> {
    data: T
    timestamp: number
    ttl: number
}

const _cache = new Map<string, CacheEntry>()
const DEFAULT_TTL_MS = 30_000

// Endpoints with custom TTLs (ms)
const CACHE_TTLS: Record<string, number> = {
    '/api/status': 10_000,        // 10s — health changes frequently
    '/api/library/sources': 60_000, // 60s — source list rarely changes
    '/api/training/quality': 120_000, // 2min — metrics are expensive
    '/api/training/costs': 120_000,
    '/api/doctor': 30_000,
    '/api/runs': 15_000,
    '/api/datasets': 60_000,
    '/api/kg/stats': 120_000,
}

function getTTL(url: string): number {
    const base = url.split('?')[0]
    return CACHE_TTLS[base] ?? DEFAULT_TTL_MS
}

export function getCached<T = unknown>(url: string): T | null {
    const entry = _cache.get(url)
    if (!entry) return null
    if (Date.now() - entry.timestamp > entry.ttl) {
        _cache.delete(url)
        return null
    }
    return entry.data as T
}

export function setCache<T = unknown>(url: string, data: T): void {
    _cache.set(url, {
        data,
        timestamp: Date.now(),
        ttl: getTTL(url),
    })
}

export function invalidateCache(urlPattern?: string): void {
    if (!urlPattern) {
        _cache.clear()
        return
    }
    for (const key of _cache.keys()) {
        if (key.includes(urlPattern)) {
            _cache.delete(key)
        }
    }
}

/** Cache stats for debugging */
export function cacheStats(): { entries: number; urls: string[] } {
    return {
        entries: _cache.size,
        urls: [..._cache.keys()],
    }
}
