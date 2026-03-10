/**
 * GraphPanel Sub-Components Architecture
 *
 * Splits the 958-line GraphPanel into focused components:
 *
 * GraphPanel.tsx (main orchestrator)
 *   ├── GraphCanvas.tsx     — Force-directed graph rendering
 *   ├── GraphSidebar.tsx    — Node detail panel + actions
 *   └── GraphToolbar.tsx    — Build/Extract/Filter controls
 *
 * Migration: Extract each component when ready.
 */

export { default as GraphPanel } from '../GraphPanel'

export interface GraphCanvasProps {
    nodes: { id: string; label: string; group?: string }[]
    edges: { source: string; target: string; weight?: number }[]
    onNodeClick: (nodeId: string) => void
    selectedNodeId: string | null
}

export interface GraphSidebarProps {
    node: {
        id: string
        label: string
        sha256?: string
        metadata?: Record<string, unknown>
    } | null
    onScholarSearch: () => void
    onCitations: () => void
    onReferences: () => void
    onClose: () => void
}

export interface GraphToolbarProps {
    onBuildGraph: () => void
    onExtractEntities: () => void
    isLoading: boolean
    nodeCount: number
    edgeCount: number
}
