import type { CSSProperties } from 'react'

/**
 * Reusable loading skeleton component — shows pulsing placeholder blocks
 * while content is loading. Three variants: list, card, paragraph.
 */

const pulseStyle: CSSProperties = {
 background: 'linear-gradient(90deg, var(--bg-secondary) 25%, var(--bg-tertiary, #2a2a3a) 50%, var(--bg-secondary) 75%)',
 backgroundSize: '200% 100%',
 animation: 'skeleton-pulse 1.5s ease-in-out infinite',
 borderRadius: 6,
}

function SkeletonLine({ width = '100%', height = 14 }: { width?: string | number; height?: number }) {
 return <div style={{ ...pulseStyle, width, height, marginBottom: 8 }} />
}

export function SkeletonList({ rows = 5 }: { rows?: number }) {
 return (
 <div style={{ padding: 16 }} role="status" aria-label="Loading content">
 {Array.from({ length: rows }, (_, i) => (
 <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
 <div style={{ ...pulseStyle, width: 32, height: 32, borderRadius: '50%', flexShrink: 0 }} />
 <div style={{ flex: 1 }}>
 <SkeletonLine width={`${60 + Math.random() * 30}%`} height={12} />
 <SkeletonLine width={`${40 + Math.random() * 20}%`} height={10} />
 </div>
 </div>
 ))}
 <span className="sr-only">Loading...</span>
 </div>
 )
}

export function SkeletonCard() {
 return (
 <div style={{ padding: 20, border: '1px solid var(--border-primary)', borderRadius: 8 }} role="status" aria-label="Loading">
 <SkeletonLine width="60%" height={18} />
 <SkeletonLine width="90%" />
 <SkeletonLine width="75%" />
 <SkeletonLine width="40%" />
 </div>
 )
}

export function SkeletonParagraph({ lines = 4 }: { lines?: number }) {
 return (
 <div style={{ padding: 16 }} role="status" aria-label="Loading content">
 {Array.from({ length: lines }, (_, i) => (
 <SkeletonLine key={i} width={i === lines - 1 ? '50%' : `${80 + Math.random() * 20}%`} />
 ))}
 </div>
 )
}

/**
 * Unified skeleton component — pick a variant and optionally set count/lines.
 */
export default function LoadingSkeleton({ variant = 'list', count = 1, lines = 4 }: {
 variant?: 'list' | 'card' | 'paragraph'
 count?: number
 lines?: number
}) {
 const items = Array.from({ length: count })
 if (variant === 'card') return <>{items.map((_, i) => <SkeletonCard key={i} />)}</>
 if (variant === 'paragraph') return <SkeletonParagraph lines={lines} />
 return <SkeletonList rows={lines} />
}
