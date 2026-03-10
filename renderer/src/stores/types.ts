/**
 * Shared types for store slices — re-exported from main store for backward compatibility
 */

export interface ToastMessage {
    id: string
    type: 'error' | 'warning' | 'info' | 'success'
    message: string
    timestamp: number
}

export interface Selection {
    type: 'document' | 'node' | 'citation' | 'workflow-node' | null
    id: string | null
    title: string | null
    content: string | null
    metadata: Record<string, unknown>
}

export interface Source {
    title: string
    uri: string
    snippet: string
    source_type: string
    rel_path: string
    file_name: string
    sha256: string
    chunk: number
    page: number | null
    section_heading: string
    tier: string | null
    doc_type: string | null
    author: string | null
    year: string | null
    score: number
    vector_score: number | null
    bm25_score: number | null
    academic_topic: string | null
}

export interface ChatMessage {
    id: string
    role: 'user' | 'assistant'
    content: string
    citations?: string[]
    sources?: Source[]
    timestamp: number
    usedModel?: string
    sourceCount?: number
    policyMode?: string
    citationCoverage?: number
    noEvidence?: boolean
    recoverySuggestions?: { keywords: string[]; message: string }
    auditStatus?: 'clean' | 'failed' | 'skipped' | 'unavailable'
    retrievalConfidence?: 'high' | 'moderate' | 'low' | 'none'
    answerLength?: 'brief' | 'standard' | 'exhaustive'
    template?: string
    pinned?: boolean
}

export interface GraphFilter {
    topic?: string
    timeRange?: [number, number]
    type?: string
}

export interface DocFocus {
    docId: string
    page?: number
}

export interface DriveStatus {
    mounted: boolean
    drivePath: string | null
    driveId: string | null
    dataRoot: string | null
}
