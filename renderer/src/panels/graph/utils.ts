/**
 * Graph utilities — extracted from GraphPanel (958 lines)
 *
 * Color palettes, layout constants, and helper functions
 * for knowledge graph visualization.
 */

/** Cluster color palette for graph nodes */
export const CLUSTER_COLORS = [
    '#4FC3F7', '#81C784', '#FFB74D', '#E57373', '#BA68C8',
    '#4DB6AC', '#FFD54F', '#F06292', '#AED581', '#7986CB',
    '#FF8A65', '#A1887F', '#90A4AE', '#DCE775', '#4DD0E1'
]

/** Node type shapes and colors */
export const NODE_TYPES: Record<string, { shape: string; color: string; label: string }> = {
    concept: { shape: 'circle', color: '#4FC3F7', label: 'Concept' },
    entity: { shape: 'diamond', color: '#81C784', label: 'Entity' },
    claim: { shape: 'square', color: '#FFB74D', label: 'Claim' },
    document: { shape: 'triangle', color: '#E57373', label: 'Document' },
    author: { shape: 'hexagon', color: '#BA68C8', label: 'Author' },
}

/** Edge type styles */
export const EDGE_TYPES: Record<string, { color: string; width: number; label: string }> = {
    cites: { color: '#4FC3F7', width: 1.5, label: 'Cites' },
    related_to: { color: '#81C784', width: 1, label: 'Related' },
    contradicts: { color: '#E57373', width: 2, label: 'Contradicts' },
    supports: { color: '#AED581', width: 1.5, label: 'Supports' },
    authored_by: { color: '#BA68C8', width: 1, label: 'By' },
}

/** Calculate node size based on connection count */
export function nodeSize(connectionCount: number, baseSize = 6): number {
    return Math.min(baseSize + Math.log2(connectionCount + 1) * 3, 24)
}

/** Format large numbers compactly */
export function formatCount(n: number): string {
    if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`
    if (n >= 1000) return `${(n / 1000).toFixed(1)}K`
    return String(n)
}
