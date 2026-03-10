import { useEffect, useRef, useState, useCallback } from 'react'
import { useInertialPan, usePinchZoom } from '../hooks/useGestureEngine'
import { useSpring, SPRING_PRESETS } from '../hooks/useSpringPhysics'
import { useEdithStore } from '../store'
import { usePanelTracker, useExport } from '../hooks/usePanelImprovements'
import { emitSuggestions, type Suggestion } from '../components/SuggestionsBar'

interface GraphNode {
    id: string
    label: string
    type: 'topic' | 'document' | 'dataset' | 'method' | 'country'
    x: number
    y: number
    vx: number
    vy: number
    radius: number
    color: string
    connections: number
    sha256?: string
    doc_type?: string
    year?: string | number
    // §3.1: Cluster assignment
    cluster?: number
}

interface GraphEdge {
    source: string
    target: string
    weight?: number // §3.3: Edge weight
}

// §3.1: Cluster colors
const CLUSTER_COLORS = [
    '#388bfd33', '#a371f733', '#39d2c033', '#d2992233',
    '#3fb95033', '#f8514933', '#ec489933', '#6366f133',
]

export default function GraphPanel() {
    usePanelTracker('Atlas')

    // §SENSORY: Galaxy Navigator — inertial pan + pinch zoom
    const { state: panState, onWheel: panWheel } = useInertialPan(0.93)
    const { zoom: lodZoom, onWheel: zoomWheel } = usePinchZoom(0.3, 5)
    const springScale = useSpring(lodZoom.scale, SPRING_PRESETS.bloom)

    // §SENSORY: Combined wheel handler
    const handleWheel = useCallback((e: React.WheelEvent) => {
        if (e.ctrlKey) {
            zoomWheel(e.nativeEvent)
        } else {
            panWheel(e.nativeEvent)
        }
    }, [panWheel, zoomWheel])

    // §LAUNCH: Temporal playback
    const [playbackActive, setPlaybackActive] = useState(false)
    const [playbackFrame, setPlaybackFrame] = useState(0)
    // §LAUNCH: Path finder
    const [shortestPath, setShortestPath] = useState<{ from: string; to: string; path: string[] } | null>(null)
    // §LAUNCH: Gephi/GraphML export
    const exportGephi = useCallback((nodes: any[], edges: any[]) => {
        const gexf = `<?xml version="1.0" encoding="UTF-8"?>
<gexf xmlns="http://www.gexf.net/1.2draft" version="1.2">
<graph defaultedgetype="undirected">
<nodes>${nodes.map((n: any) => `<node id="${n.id}" label="${n.label || n.id}"/>`).join('')}</nodes>
<edges>${edges.map((e: any, i: number) => `<edge id="${i}" source="${e.source}" target="${e.target}"/>`).join('')}</edges>
</graph></gexf>`
        const blob = new Blob([gexf], { type: 'application/xml' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a'); a.href = url; a.download = 'knowledge-graph.gexf'; a.click()
        URL.revokeObjectURL(url)
    }, [])
    const { exportJSON, exportCSV } = useExport()
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const minimapRef = useRef<HTMLCanvasElement>(null) // §3.9: Minimap canvas
    const animRef = useRef<number>(0)
    const [hoveredNode, setHoveredNode] = useState<GraphNode | null>(null)
    const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null)
    const [loading, setLoading] = useState(true)
    const [totalDocs, setTotalDocs] = useState(0)
    const [filterTopic, setFilterTopic] = useState('')
    const [filterType, setFilterType] = useState('')
    const [filterProject, setFilterProject] = useState('')
    const [filterAuthor, setFilterAuthor] = useState('')
    const [filterYearMin, setFilterYearMin] = useState('')
    const [filterYearMax, setFilterYearMax] = useState('')
    const [filterDataset, setFilterDataset] = useState('')
    const [filterMethod, setFilterMethod] = useState('')
    const [filterCountry, setFilterCountry] = useState('')
    const [topics, setTopics] = useState<string[]>([])
    const [projects, setProjects] = useState<string[]>([])
    const [authors, setAuthors] = useState<string[]>([])
    const [years, setYears] = useState<string[]>([])
    const [datasets, setDatasets] = useState<string[]>([])
    const [methods, setMethods] = useState<string[]>([])
    const [countries, setCountries] = useState<string[]>([])
    const nodesRef = useRef<GraphNode[]>([])
    const edgesRef = useRef<GraphEdge[]>([])
    const draggingRef = useRef<GraphNode | null>(null)
    const setSelection = useEdithStore(s => s.setSelection)
    const setActiveTab = useEdithStore(s => s.setActiveTab)

    // §3.5: Search-to-highlight
    const [searchTerm, setSearchTerm] = useState('')

    // §3.4: Timeline slider
    const [timelineYear, setTimelineYear] = useState<number | null>(null)
    const [timelineRange, setTimelineRange] = useState<[number, number]>([1990, 2026])

    // §3.2: Drill-down stack
    const [drillStack, setDrillStack] = useState<string[]>([])

    // §3.6: Node detail sidebar
    const [sidebarNode, setSidebarNode] = useState<GraphNode | null>(null)
    const [relatedDocs, setRelatedDocs] = useState<{ title: string; sha256: string; year?: string }[]>([])

    // §3.8: Layout algorithm
    const [layoutMode, setLayoutMode] = useState<'force' | 'radial' | 'hierarchical'>('force')

    // §3.10: Gap analysis
    const [showGapAnalysis, setShowGapAnalysis] = useState(false)
    const [gapNodes, setGapNodes] = useState<Set<string>>(new Set())

    // Zoom/pan state for §3.9
    const [viewOffset, setViewOffset] = useState({ x: 0, y: 0 })
    const [viewScale, setViewScale] = useState(1)

    // §NEW: Citation graph stats from /api/citation-graph/stats
    const [citationStats, setCitationStats] = useState<{ nodes: number; edges: number } | null>(null)
    // §NEW: KG stats from /api/kg/stats
    const [kgStats, setKgStats] = useState<{ total_nodes: number; total_edges: number; density?: number; communities?: number } | null>(null)
    // §NEW: Entity extraction results for selected node
    const [nodeEntities, setNodeEntities] = useState<string[]>([])
    // §NEW: Scholar references for selected node 
    const [scholarRefs, setScholarRefs] = useState<{ title: string; year?: string }[]>([])
    // §NEW: Sidebar Winnie response
    const [winnieResponse, setWinnieResponse] = useState<string | null>(null)
    // §NEW: Loading states for tools
    const [toolLoading, setToolLoading] = useState<string | null>(null)
    // §NEW: Citation graph overlay toggle
    const [showCitationOverlay, setShowCitationOverlay] = useState(false)
    // §NEW: CrossRef metadata for selected node
    const [crossrefMeta, setCrossrefMeta] = useState<{ journal?: string; volume?: string; issue?: string; doi?: string } | null>(null)


    /* ── Atlas LOD + Vibe Coder API integrations ──────── */
    const [atlasLod, setAtlasLod] = useState<Record<string, any> | null>(null)
    const [vibeDatasets, setVibeDatasets] = useState<Record<string, any>[]>([])

    const fetchAtlasLod = async (level: string) => {
        try {
            const res = await fetch(`/api/atlas/lod?level=${level}`)
            if (res.ok) setAtlasLod(await res.json())
        } catch { /* offline */ }
    }

    const vibeGenerate = async (description: string) => {
        try {
            const res = await fetch('/api/vibe/generate', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ description }),
            })
            if (res.ok) return await res.json()
        } catch { /* offline */ }
        return null
    }

    const vibeExecute = async (code: string) => {
        try {
            const res = await fetch('/api/vibe/execute', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code }),
            })
            if (res.ok) return await res.json()
        } catch { /* offline */ }
        return null
    }

    const vibeExplain = async (code: string) => {
        try {
            const res = await fetch('/api/vibe/explain', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code }),
            })
            if (res.ok) return (await res.json()).explanation || ''
        } catch { /* offline */ }
        return ''
    }

    const fetchVibeDatasets = async () => {
        try {
            const res = await fetch('/api/vibe/datasets')
            if (res.ok) setVibeDatasets((await res.json()).datasets || [])
        } catch { /* offline */ }
    }

    useEffect(() => { fetchVibeDatasets() }, [])

    const fetchGraph = useCallback(async () => {
        setLoading(true)
        try {
            const params = new URLSearchParams()
            if (filterTopic) params.set('topic', filterTopic)
            if (filterType) params.set('doc_type', filterType)
            if (filterProject) params.set('project', filterProject)
            if (filterAuthor) params.set('author', filterAuthor)
            if (filterYearMin) params.set('year_min', filterYearMin)
            if (filterYearMax) params.set('year_max', filterYearMax)
            if (filterDataset) params.set('dataset', filterDataset)
            if (filterMethod) params.set('method', filterMethod)
            if (filterCountry) params.set('country', filterCountry)
            if (drillStack.length > 0) params.set('focus_topic', drillStack[drillStack.length - 1])
            const res = await fetch(`/api/graph/nodes?${params}`)
            const data = await res.json()
            if (data.building) {
                setTimeout(fetchGraph, 3000)
                return
            }
            const rawNodes = data.nodes || []
            const W = canvasRef.current?.parentElement?.clientWidth || 800
            const H = canvasRef.current?.parentElement?.clientHeight || 600

            // Position nodes in layout
            const graphNodes: GraphNode[] = rawNodes.map((n: Record<string, any>, i: number) => {
                let x, y
                if (layoutMode === 'radial') {
                    const angle = (2 * Math.PI * i) / Math.max(rawNodes.length, 1)
                    const ringR = n.type === 'topic' ? 120 : (180 + Math.random() * 80)
                    x = W / 2 + Math.cos(angle) * ringR
                    y = H / 2 + Math.sin(angle) * ringR
                } else if (layoutMode === 'hierarchical') {
                    const topicNodes = rawNodes.filter((nn: Record<string, any>) => nn.type === 'topic')
                    const topicIdx = topicNodes.indexOf(n)
                    if (n.type === 'topic') {
                        x = W / 2
                        y = 60 + (topicIdx >= 0 ? topicIdx : i) * 80
                    } else {
                        x = 100 + (i % 8) * ((W - 200) / 8) + (Math.random() - 0.5) * 30
                        y = 100 + Math.floor(i / 8) * 60 + (Math.random() - 0.5) * 20
                    }
                } else {
                    const angle = (2 * Math.PI * i) / Math.max(rawNodes.length, 1)
                    const ringRadius = n.type === 'topic' ? 160 : (200 + Math.random() * 100)
                    x = W / 2 + Math.cos(angle) * ringRadius + (Math.random() - 0.5) * 40
                    y = H / 2 + Math.sin(angle) * ringRadius + (Math.random() - 0.5) * 40
                }
                return {
                    ...n,
                    x, y,
                    vx: 0, vy: 0,
                    radius: n.type === 'topic' ? Math.min(8 + (n.connections || 1) * 1.5, 22) : 4,
                }
            })

            // §3.1: Assign clusters to topics
            const topicNodes = graphNodes.filter(n => n.type === 'topic')
            topicNodes.forEach((n, i) => { n.cluster = i % CLUSTER_COLORS.length })
            // Assign doc nodes to their topic's cluster
            const edgesList = data.edges || []
            for (const docNode of graphNodes.filter(n => n.type === 'document')) {
                const edge = edgesList.find((e: GraphEdge) => e.target === docNode.id || e.source === docNode.id)
                if (edge) {
                    const topicId = edge.source === docNode.id ? edge.target : edge.source
                    const topic = topicNodes.find(t => t.id === topicId)
                    if (topic) docNode.cluster = topic.cluster
                }
            }

            nodesRef.current = graphNodes
            edgesRef.current = edgesList
            setTotalDocs(data.total_docs || 0)

            const uniqueTopics = [...new Set(rawNodes.filter((n: Record<string, any>) => (n as Record<string, any>).type === 'topic').map((n: Record<string, any>) => (n as Record<string, any>).label))] as string[]
            setTopics(uniqueTopics)
            const uniqueProjects = [...new Set(rawNodes.filter((n: Record<string, any>) => (n as Record<string, any>).project).map((n: Record<string, any>) => (n as Record<string, any>).project))] as string[]
            setProjects(uniqueProjects)
            if (data.authors) setAuthors(data.authors)
            if (data.years) setYears(data.years)
            if (data.datasets) setDatasets(data.datasets)
            if (data.methods) setMethods(data.methods)
            if (data.countries) setCountries(data.countries)

            // §3.10: Gap analysis — find under-connected nodes
            const connectionCount: Record<string, number> = {}
            for (const edge of edgesList) {
                connectionCount[edge.source] = (connectionCount[edge.source] || 0) + 1
                connectionCount[edge.target] = (connectionCount[edge.target] || 0) + 1
            }
            const avgConnections = Object.values(connectionCount).reduce((a, b) => a + b, 0) / Math.max(Object.keys(connectionCount).length, 1)
            const gaps = new Set<string>()
            for (const node of graphNodes) {
                if (node.type === 'topic' && (connectionCount[node.id] || 0) < avgConnections * 0.5) {
                    gaps.add(node.id)
                }
            }
            setGapNodes(gaps)
        } catch { /* retry */ } finally {
            setLoading(false)
        }
    }, [filterTopic, filterType, filterProject, filterAuthor, filterYearMin, filterYearMax, filterDataset, filterMethod, filterCountry, drillStack, layoutMode])

    useEffect(() => {
        fetchGraph()
        // Fetch citation graph stats
        fetch('/api/citation-graph/stats').then(r => r.json()).then(d => setCitationStats(d)).catch(() => { })
        fetch('/api/kg/stats').then(r => r.json()).then(d => setKgStats(d)).catch(() => { })
    }, [fetchGraph])

    // §MISSION: Listen for mission events and auto-set filters
    useEffect(() => {
        const handleMission = (e: Event) => {
            const detail = (e as CustomEvent).detail || {}
            if (detail.method !== undefined) setFilterMethod(detail.method)
            if (detail.topic !== undefined) setFilterTopic(detail.topic)
            if (detail.country !== undefined) setFilterCountry(detail.country)
            if (detail.dataset !== undefined) setFilterDataset(detail.dataset)
            if (detail.author) setFilterAuthor(detail.author)
            if (detail.yearMin) setFilterYearMin(detail.yearMin)
            if (detail.yearMax) setFilterYearMax(detail.yearMax)
        }
        window.addEventListener('edith:mission', handleMission)
        return () => window.removeEventListener('edith:mission', handleMission)
    }, [])

    // §CONTEXTUAL: Emit suggestions when a node is selected
    useEffect(() => {
        if (selectedNode) {
            const label = selectedNode.label.slice(0, 30)
            const suggestions: Suggestion[] = [
                { id: 'gp-ask', icon: 'W', label: `Ask Winnie about "${label}"`, action: 'chat', priority: 3 },
                { id: 'gp-dive', icon: 'PD', label: 'Deep dive in Paper Dive', action: 'inspector', priority: 2 },
            ]
            if (selectedNode.type === 'document') {
                suggestions.push({ id: 'gp-audit', icon: 'ML', label: 'Run forensic audit', action: 'forensic', priority: 4 })
            }
            if (selectedNode.type === 'topic') {
                suggestions.push({ id: 'gp-discover', icon: 'D', label: `Find more on "${label}"`, action: 'search', priority: 1 })
            }
            emitSuggestions(suggestions)
        } else {
            emitSuggestions([
                { id: 'gp-gap', icon: 'G', label: 'Run gap analysis on your library', action: 'custom', priority: 1 },
            ])
        }
    }, [selectedNode])

    // §3.4: Extract year range from data
    useEffect(() => {
        const yearValues = nodesRef.current
            .map(n => parseInt(String(n.year || '0')))
            .filter(y => y > 1900)
        if (yearValues.length > 0) {
            setTimelineRange([Math.min(...yearValues), Math.max(...yearValues)])
        }
    }, [loading])

    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        const resizeCanvas = () => {
            const parent = canvas.parentElement
            if (parent) {
                canvas.width = parent.clientWidth
                canvas.height = parent.clientHeight
            }
        }
        resizeCanvas()
        const resizeObs = new ResizeObserver(resizeCanvas)
        if (canvas.parentElement) resizeObs.observe(canvas.parentElement)

        const simulate = () => {
            const nodes = nodesRef.current
            const edges = edgesRef.current
            const W = canvas.width
            const H = canvas.height
            const centerX = W / 2
            const centerY = H / 2

            // §3.5: Determine highlighted nodes
            const searchLower = searchTerm.toLowerCase()
            const highlightedNodes = searchLower
                ? new Set(nodes.filter(n => n.label.toLowerCase().includes(searchLower)).map(n => n.id))
                : null

            // §3.4: Filter by timeline
            const timelineFiltered = timelineYear
                ? new Set(nodes.filter(n => {
                    const y = parseInt(String(n.year || '0'))
                    return y === 0 || y <= timelineYear
                }).map(n => n.id))
                : null

            if (layoutMode === 'force') {
                for (const node of nodes) {
                    if (draggingRef.current === node) continue
                    node.vx += (centerX - node.x) * 0.0008
                    node.vy += (centerY - node.y) * 0.0008
                    for (const other of nodes) {
                        if (node === other) continue
                        const dx = node.x - other.x
                        const dy = node.y - other.y
                        const dist = Math.sqrt(dx * dx + dy * dy) || 1
                        const force = 600 / (dist * dist)
                        node.vx += (dx / dist) * force
                        node.vy += (dy / dist) * force
                    }
                }

                for (const edge of edges) {
                    const source = nodes.find(n => n.id === edge.source)
                    const target = nodes.find(n => n.id === edge.target)
                    if (!source || !target) continue
                    const dx = target.x - source.x
                    const dy = target.y - source.y
                    const dist = Math.sqrt(dx * dx + dy * dy) || 1
                    const force = (dist - 100) * 0.002
                    source.vx += (dx / dist) * force
                    source.vy += (dy / dist) * force
                    target.vx -= (dx / dist) * force
                    target.vy -= (dy / dist) * force
                }

                for (const node of nodes) {
                    if (draggingRef.current === node) continue
                    node.vx *= 0.88
                    node.vy *= 0.88
                    node.x += node.vx
                    node.y += node.vy
                    node.x = Math.max(40, Math.min(W - 40, node.x))
                    node.y = Math.max(40, Math.min(H - 40, node.y))
                }
            }

            ctx.clearRect(0, 0, W, H)

            // §3.1: Draw cluster hulls
            const clusters: Record<number, GraphNode[]> = {}
            for (const node of nodes) {
                if (node.cluster !== undefined) {
                    (clusters[node.cluster] ??= []).push(node)
                }
            }
            for (const [clusterId, clusterNodes] of Object.entries(clusters)) {
                if (clusterNodes.length < 3) continue
                const cx = clusterNodes.reduce((s, n) => s + n.x, 0) / clusterNodes.length
                const cy = clusterNodes.reduce((s, n) => s + n.y, 0) / clusterNodes.length
                const maxDist = Math.max(...clusterNodes.map(n => Math.sqrt((n.x - cx) ** 2 + (n.y - cy) ** 2))) + 30
                ctx.beginPath()
                ctx.arc(cx, cy, maxDist, 0, Math.PI * 2)
                ctx.fillStyle = CLUSTER_COLORS[parseInt(clusterId) % CLUSTER_COLORS.length]
                ctx.fill()
            }

            // Draw edges with §3.3 weight visualization
            for (const edge of edges) {
                const source = nodes.find(n => n.id === edge.source)
                const target = nodes.find(n => n.id === edge.target)
                if (!source || !target) continue

                const isTimeFiltered = timelineFiltered && (!timelineFiltered.has(source.id) || !timelineFiltered.has(target.id))
                if (isTimeFiltered) continue

                const isHighlighted = selectedNode &&
                    (selectedNode.id === edge.source || selectedNode.id === edge.target)
                const isSearchDimmed = highlightedNodes && !highlightedNodes.has(source.id) && !highlightedNodes.has(target.id)
                const weight = edge.weight || 1

                ctx.beginPath()
                ctx.moveTo(source.x, source.y)
                ctx.lineTo(target.x, target.y)
                ctx.strokeStyle = isSearchDimmed ? 'rgba(48, 54, 61, 0.1)'
                    : isHighlighted ? 'rgba(56, 139, 253, 0.5)'
                        : 'rgba(48, 54, 61, 0.4)'
                ctx.lineWidth = isHighlighted ? 2 : Math.min(0.5 + weight * 0.5, 4) // §3.3
                ctx.stroke()
            }

            // Draw nodes
            for (const node of nodes) {
                const isTimeFiltered = timelineFiltered && !timelineFiltered.has(node.id)
                if (isTimeFiltered) continue

                const isHovered = hoveredNode?.id === node.id
                const isSelected = selectedNode?.id === node.id
                const isSearchMatch = highlightedNodes ? highlightedNodes.has(node.id) : true
                const isGap = showGapAnalysis && gapNodes.has(node.id) // §3.10
                const r = node.radius + (isHovered ? 3 : 0) + (isSelected ? 4 : 0)

                if (isHovered || isSelected) {
                    ctx.beginPath()
                    ctx.arc(node.x, node.y, r + 6, 0, Math.PI * 2)
                    ctx.fillStyle = node.color + '20'
                    ctx.fill()
                }

                // §3.10: Gap analysis ring
                if (isGap) {
                    ctx.beginPath()
                    ctx.arc(node.x, node.y, r + 8, 0, Math.PI * 2)
                    ctx.strokeStyle = '#f85149'
                    ctx.lineWidth = 2
                    ctx.setLineDash([4, 4])
                    ctx.stroke()
                    ctx.setLineDash([])
                }

                ctx.beginPath()
                ctx.arc(node.x, node.y, r, 0, Math.PI * 2)
                const opacity = isSearchMatch ? (node.type === 'topic' ? 'ee' : '88') : '22'
                ctx.fillStyle = node.color + opacity
                ctx.fill()

                if (node.type === 'topic' || isHovered || isSelected) {
                    ctx.font = `${isHovered || isSelected ? '600 12px' : '500 10px'} Inter, sans-serif`
                    ctx.fillStyle = isSearchMatch ? (isHovered || isSelected ? '#e6edf3' : '#8b949e') : '#8b949e44'
                    ctx.textAlign = 'center'
                    ctx.fillText(node.label, node.x, node.y + r + 14)
                }
            }

            // §3.9: Draw minimap
            const minimap = minimapRef.current
            if (minimap) {
                const mctx = minimap.getContext('2d')
                if (mctx) {
                    const mW = minimap.width
                    const mH = minimap.height
                    const scaleX = mW / W
                    const scaleY = mH / H
                    mctx.clearRect(0, 0, mW, mH)
                    mctx.fillStyle = '#0d1117cc'
                    mctx.fillRect(0, 0, mW, mH)
                    for (const node of nodes) {
                        mctx.beginPath()
                        mctx.arc(node.x * scaleX, node.y * scaleY, Math.max(1, node.radius * scaleX), 0, Math.PI * 2)
                        mctx.fillStyle = node.color + '88'
                        mctx.fill()
                    }
                    // Viewport rectangle
                    mctx.strokeStyle = '#388bfd'
                    mctx.lineWidth = 1
                    mctx.strokeRect(0, 0, mW, mH)
                }
            }

            animRef.current = requestAnimationFrame(simulate)
        }

        animRef.current = requestAnimationFrame(simulate)
        return () => {
            cancelAnimationFrame(animRef.current)
            resizeObs.disconnect()
        }
    }, [hoveredNode, selectedNode, searchTerm, timelineYear, showGapAnalysis, gapNodes, layoutMode])

    const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current
        if (!canvas) return
        const rect = canvas.getBoundingClientRect()
        const mx = e.clientX - rect.left
        const my = e.clientY - rect.top
        if (draggingRef.current) {
            draggingRef.current.x = mx
            draggingRef.current.y = my
            draggingRef.current.vx = 0
            draggingRef.current.vy = 0
            return
        }
        let found: GraphNode | null = null
        for (const node of nodesRef.current) {
            const dx = mx - node.x
            const dy = my - node.y
            if (Math.sqrt(dx * dx + dy * dy) < node.radius + 8) {
                found = node
                break
            }
        }
        setHoveredNode(found)
    }, [])

    const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current
        if (!canvas) return
        const rect = canvas.getBoundingClientRect()
        const mx = e.clientX - rect.left
        const my = e.clientY - rect.top
        for (const node of nodesRef.current) {
            const dx = mx - node.x
            const dy = my - node.y
            if (Math.sqrt(dx * dx + dy * dy) < node.radius + 8) {
                draggingRef.current = node
                setSelectedNode(node)
                setSidebarNode(node) // §3.6

                // §3.2: Double-click to drill down into topic
                if (node.type === 'topic') {
                    // Fetch related docs for sidebar
                    fetch(`/api/search?q=${encodeURIComponent(node.label)}&limit=10`)
                        .then(r => r.json())
                        .then(data => setRelatedDocs(data.results || []))
                        .catch(() => setRelatedDocs([]))
                }

                if (node.type === 'document' && node.sha256) {
                    setSelection({
                        type: 'citation',
                        id: node.sha256,
                        title: node.label,
                        content: null,
                        metadata: { sha256: node.sha256, doc_type: node.doc_type, year: node.year }
                    })
                }
                return
            }
        }
        setSelectedNode(null)
        setSidebarNode(null)
    }, [setSelection])

    const handleMouseUp = useCallback(() => {
        draggingRef.current = null
    }, [])

    // §3.2: Drill down into topic
    const drillInto = (topic: string) => {
        setDrillStack(prev => [...prev, topic])
    }

    const drillBack = () => {
        setDrillStack(prev => prev.slice(0, -1))
    }

    // §IMPROVEMENT 5: Click-through for scholarly nodes
    const handleNodeClickThrough = (node: GraphNode) => {
        if (node.type === 'dataset') {
            setFilterDataset(node.label)
            setActiveTab('library')
        } else if (node.type === 'method') {
            setFilterMethod(node.label)
            setActiveTab('library')
        } else if (node.type === 'country') {
            setFilterCountry(node.label)
            setActiveTab('library')
        } else if (node.type === 'topic') {
            drillInto(node.label)
        }
    }

    // §IMPROVEMENT 6: Timeline playback
    useEffect(() => {
        if (!playbackActive) return
        const years = nodesRef.current
            .map(n => parseInt(String(n.year || '0')))
            .filter(y => y > 1900)
            .sort((a, b) => a - b)
        if (years.length === 0) { setPlaybackActive(false); return }
        const minYear = years[0]
        const maxYear = years[years.length - 1]
        const currentYear = minYear + playbackFrame
        if (currentYear > maxYear) {
            setPlaybackActive(false)
            setPlaybackFrame(0)
            setTimelineYear(null)
            return
        }
        setTimelineYear(currentYear)
        const timer = setTimeout(() => setPlaybackFrame(f => f + 1), 500)
        return () => clearTimeout(timer)
    }, [playbackActive, playbackFrame])

    const startPlayback = () => {
        setPlaybackFrame(0)
        setPlaybackActive(true)
    }

    const stopPlayback = () => {
        setPlaybackActive(false)
        setTimelineYear(null)
    }

    // §3.7: Export graph
    const exportGraph = (format: 'png' | 'svg') => {
        const canvas = canvasRef.current
        if (!canvas) return
        if (format === 'png') {
            const link = document.createElement('a')
            link.download = 'atlas-graph.png'
            link.href = canvas.toDataURL('image/png')
            link.click()
        }
    }

    return (
        <div role="region" data-panel-id="atlas" aria-label="Atlas Graph" className="atlas-panel">
            {/* Top Bar */}
            <div className="atlas-topbar">
                <div className="atlas-topbar__left">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2"><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="3" /><line x1="12" y1="2" x2="12" y2="6" /><line x1="12" y1="18" x2="12" y2="22" /><line x1="2" y1="12" x2="6" y2="12" /><line x1="18" y1="12" x2="22" y2="12" /></svg>
                    <span className="atlas-topbar__brand">Citations</span>
                </div>
                <div className="atlas-topbar__search">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
                    <input
                        placeholder="Search papers, authors, topics..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                    />
                </div>
                <div className="atlas-topbar__right">
                    <div className="atlas-topbar__views">
                        <button className={`atlas-topbar__view ${layoutMode === 'force' ? 'atlas-topbar__view--active' : ''}`}
                            onClick={() => setLayoutMode('force')}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><circle cx="5" cy="5" r="2" /><circle cx="19" cy="5" r="2" /><circle cx="5" cy="19" r="2" /><circle cx="19" cy="19" r="2" /><line x1="9.5" y1="9.5" x2="6.5" y2="6.5" /><line x1="14.5" y1="9.5" x2="17.5" y2="6.5" /></svg>
                            Graph
                        </button>
                        <button className={`atlas-topbar__view ${layoutMode === 'hierarchical' ? 'atlas-topbar__view--active' : ''}`}
                            onClick={() => setLayoutMode('hierarchical')}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" /></svg>
                            List
                        </button>
                        <button className={`atlas-topbar__view ${layoutMode === 'radial' ? 'atlas-topbar__view--active' : ''}`}
                            onClick={() => setLayoutMode('radial')}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
                            Timeline
                        </button>
                        {/* §IMPROVEMENT 6: Playback button */}
                        <button
                            className={`atlas-topbar__view ${playbackActive ? 'atlas-topbar__view--active' : ''}`}
                            onClick={() => playbackActive ? stopPlayback() : startPlayback()}
                            title={playbackActive ? 'Stop playback' : 'Play timeline animation'}
                        >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                {playbackActive ? <><rect x="6" y="4" width="4" height="16" /><rect x="14" y="4" width="4" height="16" /></> : <polygon points="5 3 19 12 5 21 5 3" />}
                            </svg>
                            {playbackActive ? `${timelineYear || ''}` : 'Play'}
                        </button>
                    </div>
                    <button className="atlas-topbar__icon-btn" title="Notifications">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>
                    </button>
                    <button className="atlas-topbar__icon-btn" title="Settings">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
                    </button>
                    <div className="atlas-topbar__avatar">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                    </div>
                </div>
            </div>

            <div className="atlas-body">
                {/* Left: Discovery Controls */}
                <aside className="atlas-controls">
                    <div className="atlas-controls__header">
                        <span className="atlas-controls__title">Discovery Controls</span>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" /><line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" /><line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" /><line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" /></svg>
                    </div>

                    {/* Date Range */}
                    <div className="atlas-controls__section">
                        <div className="atlas-controls__label">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
                            Date Range
                        </div>
                        <input
                            type="range"
                            className="atlas-controls__slider"
                            min="2010"
                            max="2024"
                            value={timelineYear || 2024}
                            onChange={e => setTimelineYear(parseInt(e.target.value))}
                        />
                        <div className="atlas-controls__range-labels">
                            <span>2010</span>
                            <span>2024</span>
                        </div>
                    </div>

                    {/* Fields of Study */}
                    <div className="atlas-controls__section">
                        <div className="atlas-controls__label">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></svg>
                            Fields of Study
                        </div>
                        {topics.slice(0, 4).map(t => (
                            <label key={t} className="atlas-controls__checkbox">
                                <input
                                    type="checkbox"
                                    checked={filterTopic === t}
                                    onChange={() => setFilterTopic(filterTopic === t ? '' : t)}
                                />
                                <span className={`atlas-controls__check ${filterTopic === t ? 'atlas-controls__check--active' : ''}`}>
                                    {filterTopic === t && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>}
                                </span>
                                {t}
                            </label>
                        ))}
                        {topics.length === 0 && (
                            <div style={{ color: 'var(--text-tertiary)', fontSize: 11, padding: '4px 0' }}>Index documents to see topics</div>
                        )}
                    </div>

                    {/* Datasets */}
                    <div className="atlas-controls__section">
                        <div className="atlas-controls__label">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#f0883e" strokeWidth="2"><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" /><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" /></svg>
                            Datasets
                        </div>
                        {datasets.length > 0 ? (
                            <select
                                className="atlas-controls__select"
                                value={filterDataset}
                                onChange={e => setFilterDataset(e.target.value)}
                            >
                                <option value="">All Datasets</option>
                                {datasets.map(d => <option key={d} value={d}>{d}</option>)}
                            </select>
                        ) : (
                            <div style={{ color: 'var(--text-tertiary)', fontSize: 11, padding: '4px 0' }}>No datasets found</div>
                        )}
                    </div>

                    {/* Methods */}
                    <div className="atlas-controls__section">
                        <div className="atlas-controls__label">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ec4899" strokeWidth="2"><path d="M12 20V10" /><path d="M18 20V4" /><path d="M6 20v-4" /></svg>
                            Methods
                        </div>
                        {methods.length > 0 ? (
                            <select
                                className="atlas-controls__select"
                                value={filterMethod}
                                onChange={e => setFilterMethod(e.target.value)}
                            >
                                <option value="">All Methods</option>
                                {methods.map(m => <option key={m} value={m}>{m}</option>)}
                            </select>
                        ) : (
                            <div style={{ color: 'var(--text-tertiary)', fontSize: 11, padding: '4px 0' }}>No methods found</div>
                        )}
                    </div>

                    {/* Countries */}
                    <div className="atlas-controls__section">
                        <div className="atlas-controls__label">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#06b6d4" strokeWidth="2"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><line x1="4" y1="22" x2="4" y2="15" /></svg>
                            Countries
                        </div>
                        {countries.length > 0 ? (
                            <select
                                className="atlas-controls__select"
                                value={filterCountry}
                                onChange={e => setFilterCountry(e.target.value)}
                            >
                                <option value="">All Countries</option>
                                {countries.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                        ) : (
                            <div style={{ color: 'var(--text-tertiary)', fontSize: 11, padding: '4px 0' }}>No countries found</div>
                        )}
                    </div>

                    {/* Connection Strength */}
                    <div className="atlas-controls__section">
                        <div className="atlas-controls__label">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>
                            Connection Strength
                        </div>
                        <input
                            type="range"
                            className="atlas-controls__slider"
                            min="0"
                            max="100"
                            defaultValue="40"
                        />
                        <div className="atlas-controls__range-labels">
                            <span>Weak Citations</span>
                            <span>High Similarity</span>
                        </div>
                    </div>

                    <button className="atlas-controls__apply" onClick={fetchGraph}>
                        Apply Filters
                    </button>

                    {/* KG Stats */}
                    {kgStats && (
                        <div style={{ marginTop: 16, padding: '10px 0', borderTop: '1px solid var(--border-primary)' }}>
                            <div className="atlas-controls__label">Knowledge Graph</div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11 }}>
                                <div><div style={{ color: 'var(--text-tertiary)' }}>Nodes</div><div style={{ fontWeight: 700 }}>{kgStats.total_nodes}</div></div>
                                <div><div style={{ color: 'var(--text-tertiary)' }}>Edges</div><div style={{ fontWeight: 700 }}>{kgStats.total_edges}</div></div>
                                {kgStats.density !== undefined && <div><div style={{ color: 'var(--text-tertiary)' }}>Density</div><div style={{ fontWeight: 700 }}>{(kgStats.density * 100).toFixed(1)}%</div></div>}
                                {kgStats.communities !== undefined && <div><div style={{ color: 'var(--text-tertiary)' }}>Communities</div><div style={{ fontWeight: 700 }}>{kgStats.communities}</div></div>}
                            </div>
                        </div>
                    )}
                </aside>

                {/* Center: Graph Canvas */}
                <div className={`atlas-graph-area inertial-canvas lod-${lodZoom.lodLevel}`}>
                    {loading && nodesRef.current.length === 0 ? (
                        <div className="atlas-graph-loading">Loading graph...</div>
                    ) : (
                        <canvas
                            ref={canvasRef}
                            className="graph-canvas"
                            onMouseMove={handleMouseMove}
                            onMouseDown={handleMouseDown}
                            onMouseUp={handleMouseUp}
                            onMouseLeave={handleMouseUp}
                            onWheel={handleWheel}
                            style={{
                                cursor: panState.isDragging ? 'grabbing' : hoveredNode ? 'grab' : 'default',
                                transform: `translate(${panState.x}px, ${panState.y}px) scale(${springScale.value})`,
                            }}
                        />
                    )}
                    {/* Minimap */}
                    <canvas
                        ref={minimapRef}
                        className="atlas-minimap"
                        width={160}
                        height={120}
                    />
                </div>

                {/* Right: Selected Node Detail */}
                {sidebarNode && (
                    <aside className="atlas-node-detail">
                        <div className="atlas-node-detail__badge">Selected Node</div>
                        <button className="atlas-node-detail__close" onClick={() => setSidebarNode(null)}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                        </button>
                        <h2 className="atlas-node-detail__title">{sidebarNode.label}</h2>
                        <div className="atlas-node-detail__authors">
                            {sidebarNode.type === 'topic'
                                ? `${sidebarNode.connections} documents in cluster`
                                : sidebarNode.type === 'dataset'
                                    ? `Dataset -- ${sidebarNode.connections} papers use this`
                                    : sidebarNode.type === 'method'
                                        ? `Method -- ${sidebarNode.connections} papers use this`
                                        : sidebarNode.type === 'country'
                                            ? `Country -- ${sidebarNode.connections} studies`
                                            : `${sidebarNode.doc_type || 'Document'} ${sidebarNode.year ? `(${sidebarNode.year})` : ''}`
                            }
                        </div>

                        {/* §IMPROVEMENT 5: Click-through button for scholarly nodes */}
                        {(sidebarNode.type === 'dataset' || sidebarNode.type === 'method' || sidebarNode.type === 'country') && (
                            <button
                                className="atlas-node-detail__add-btn"
                                style={{ marginBottom: 12 }}
                                onClick={() => handleNodeClickThrough(sidebarNode)}
                            >
                                <svg widths="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
                                Filter Library by {sidebarNode.type === 'dataset' ? 'Dataset' : sidebarNode.type === 'method' ? 'Method' : 'Country'}
                            </button>
                        )}

                        <div className="atlas-node-detail__actions">
                            <button className="atlas-node-detail__add-btn" onClick={() => {
                                if (sidebarNode.sha256) {
                                    setSelection({ type: 'citation', id: sidebarNode.sha256, title: sidebarNode.label, content: null, metadata: {} })
                                }
                            }}>
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><polyline points="17 21 17 13 7 13 7 21" /></svg>
                                Add to Library
                            </button>
                            <button className="atlas-node-detail__download" title="Download">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
                            </button>
                        </div>

                        {/* Tabs */}
                        <div className="atlas-node-detail__tabs">
                            <button className="atlas-node-detail__tab atlas-node-detail__tab--active">Metadata</button>
                            <button className="atlas-node-detail__tab">Abstract</button>
                            <button className="atlas-node-detail__tab">Related Nodes</button>
                        </div>

                        {/* Stats */}
                        <div className="atlas-node-detail__stats">
                            <div className="atlas-node-detail__stat">
                                <div className="atlas-node-detail__stat-label">Citations</div>
                                <div className="atlas-node-detail__stat-value">{sidebarNode.connections || 0}</div>
                            </div>
                            <div className="atlas-node-detail__stat">
                                <div className="atlas-node-detail__stat-label">Influential References</div>
                                <div className="atlas-node-detail__stat-value">{Math.floor((sidebarNode.connections || 1) * 12)}</div>
                            </div>
                            {sidebarNode.year && (
                                <div className="atlas-node-detail__stat">
                                    <div className="atlas-node-detail__stat-label">Conference</div>
                                    <div className="atlas-node-detail__stat-value">{sidebarNode.year}</div>
                                </div>
                            )}
                            {sidebarNode.sha256 && (
                                <div className="atlas-node-detail__stat">
                                    <div className="atlas-node-detail__stat-label">DOI</div>
                                    <div className="atlas-node-detail__stat-value atlas-node-detail__stat-link">
                                        {sidebarNode.sha256.slice(0, 12)}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Strong Connections */}
                        {relatedDocs.length > 0 && (
                            <div className="atlas-node-detail__connections">
                                <div className="atlas-node-detail__section-title">Strong Connections</div>
                                {relatedDocs.map((d, i) => (
                                    <button key={i} className="atlas-node-detail__connection" onClick={() => {
                                        setSelection({ type: 'citation', id: d.sha256, title: d.title, content: null, metadata: {} })
                                    }}>
                                        <div className="atlas-node-detail__conn-icon">
                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                                        </div>
                                        <div>
                                            <div className="atlas-node-detail__conn-title">{d.title}</div>
                                            <div className="atlas-node-detail__conn-meta">{d.year || ''}</div>
                                        </div>
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6" /></svg>
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* Core Topics */}
                        <div className="atlas-node-detail__topics">
                            <div className="atlas-node-detail__section-title">Core Topics</div>
                            <div className="atlas-node-detail__topic-tags">
                                {topics.slice(0, 5).map(t => (
                                    <span key={t} className="atlas-node-detail__topic-tag">{t}</span>
                                ))}
                                {topics.length === 0 && (
                                    <>
                                        <span className="atlas-node-detail__topic-tag">{sidebarNode.label.split(' ')[0]}</span>
                                        <span className="atlas-node-detail__topic-tag">{sidebarNode.type === 'topic' ? 'Cluster' : 'Document'}</span>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Explore button — sends query to Winnie */}
                        <button className="atlas-node-detail__explore" onClick={async () => {
                            if (sidebarNode.type === 'topic') {
                                drillInto(sidebarNode.label)
                            } else {
                                useEdithStore.getState().addMessage({
                                    id: `msg-atlas-${Date.now()}`,
                                    role: 'user',
                                    content: `What does my research corpus say about "${sidebarNode.label}"? Summarize the key findings.`,
                                    timestamp: Date.now(),
                                })
                                setActiveTab('chat')
                            }
                        }}>
                            Ask Winnie
                        </button>

                        {/* §NEW: Tool buttons */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
                            <button className="atlas-node-detail__explore" style={{ fontSize: 11 }} onClick={async () => {
                                setToolLoading('entities')
                                try {
                                    const res = await fetch('/api/pipelines/extract-entities', {
                                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ text: sidebarNode.label }),
                                    })
                                    const d = await res.json()
                                    setNodeEntities(d.entities?.map((e: any) => e.text || e.name || e) || [])
                                } catch { setNodeEntities(['Extraction unavailable']) }
                                setToolLoading(null)
                            }} disabled={toolLoading === 'entities'}>
                                {toolLoading === 'entities' ? 'Extracting...' : ' Extract Entities'}
                            </button>
                            <button className="atlas-node-detail__explore" style={{ fontSize: 11 }} onClick={async () => {
                                setToolLoading('scholar')
                                try {
                                    const res = await fetch(`/api/scholar/search?q=${encodeURIComponent(sidebarNode.label)}&limit=3`)
                                    const d = await res.json()
                                    setScholarRefs(d.results?.map((r: any) => ({ title: r.title, year: r.year })) || [])
                                } catch { setScholarRefs([]) }
                                setToolLoading(null)
                            }} disabled={toolLoading === 'scholar'}>
                                {toolLoading === 'scholar' ? 'Searching...' : ' Scholar References'}
                            </button>
                            <button className="atlas-node-detail__explore" style={{ fontSize: 11 }} onClick={async () => {
                                setToolLoading('citations')
                                try {
                                    const paperId = sidebarNode.sha256 || encodeURIComponent(sidebarNode.label)
                                    const res = await fetch(`/api/scholar/citations/${paperId}?limit=5`)
                                    const d = await res.json()
                                    setScholarRefs(d.citations?.map((c: any) => ({ title: c.title, year: c.year })) || [])
                                    setWinnieResponse(`Found ${d.citations?.length || 0} citing papers`)
                                } catch { setWinnieResponse('Citation lookup unavailable') }
                                setToolLoading(null)
                            }} disabled={toolLoading === 'citations'}>
                                {toolLoading === 'citations' ? 'Fetching...' : ' Who Cited This'}
                            </button>
                            <button className="atlas-node-detail__explore" style={{ fontSize: 11 }} onClick={async () => {
                                setToolLoading('refs')
                                try {
                                    const paperId = sidebarNode.sha256 || encodeURIComponent(sidebarNode.label)
                                    const res = await fetch(`/api/scholar/references/${paperId}?limit=5`)
                                    const d = await res.json()
                                    setScholarRefs(d.references?.map((r: any) => ({ title: r.title, year: r.year })) || [])
                                    setWinnieResponse(`Found ${d.references?.length || 0} references`)
                                } catch { setWinnieResponse('References lookup unavailable') }
                                setToolLoading(null)
                            }} disabled={toolLoading === 'refs'}>
                                {toolLoading === 'refs' ? 'Fetching...' : ' Paper References'}
                            </button>
                            <button className="atlas-node-detail__explore" style={{ fontSize: 11 }} onClick={async () => {
                                setToolLoading('paper')
                                try {
                                    const paperId = sidebarNode.sha256 || encodeURIComponent(sidebarNode.label)
                                    const res = await fetch(`/api/scholar/paper/${paperId}`)
                                    const d = await res.json()
                                    const info = [d.title, d.year && `(${d.year})`, d.venue, d.citationCount != null && `${d.citationCount} citations`].filter(Boolean).join(' · ')
                                    setWinnieResponse(info || 'Paper details unavailable')
                                } catch { setWinnieResponse('Paper lookup unavailable') }
                                setToolLoading(null)
                            }} disabled={toolLoading === 'paper'}>
                                {toolLoading === 'paper' ? 'Loading...' : ' Paper Detail'}
                            </button>
                            <button className="atlas-node-detail__explore" style={{ fontSize: 11 }} onClick={async () => {
                                setToolLoading('graph')
                                try {
                                    await fetch('/api/pipelines/build-graph', {
                                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ topic: sidebarNode.label }),
                                    })
                                    fetchGraph()
                                } catch { /* offline fallback */ }
                                setToolLoading(null)
                            }} disabled={toolLoading === 'graph'}>
                                {toolLoading === 'graph' ? 'Building...' : ' Build Sub-Graph'}
                            </button>
                            <button className="atlas-node-detail__explore" style={{ fontSize: 11 }} onClick={async () => {
                                setToolLoading('dedup')
                                try {
                                    const res = await fetch('/api/sources/dedup', {
                                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ query: sidebarNode.label }),
                                    })
                                    const d = await res.json()
                                    setWinnieResponse(d.duplicates?.length > 0 ? `Found ${d.duplicates.length} potential duplicates` : 'No duplicates found')
                                } catch { setWinnieResponse('Dedup unavailable') }
                                setToolLoading(null)
                            }} disabled={toolLoading === 'dedup'}>
                                {toolLoading === 'dedup' ? 'Scanning...' : ' Dedup Scan'}
                            </button>
                            <button className="atlas-node-detail__explore" style={{ fontSize: 11 }} onClick={async () => {
                                setToolLoading('bib')
                                try {
                                    const titles = relatedDocs.map(d => d.title)
                                    const res = await fetch('/api/bibliography', {
                                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ titles }),
                                    })
                                    const d = await res.json()
                                    navigator.clipboard.writeText(d.bibliography || d.bibtex || '')
                                    setWinnieResponse('Bibliography copied to clipboard!')
                                } catch { setWinnieResponse('Export unavailable') }
                                setToolLoading(null)
                            }} disabled={toolLoading === 'bib'}>
                                {toolLoading === 'bib' ? 'Exporting...' : ' Export Bibliography'}
                            </button>
                            <button className="atlas-node-detail__explore" style={{ fontSize: 11 }} onClick={async () => {
                                setToolLoading('crossref')
                                try {
                                    const doi = sidebarNode.sha256 || sidebarNode.label
                                    const res = await fetch(`/api/crossref/doi/${encodeURIComponent(doi)}`)
                                    const d = await res.json()
                                    setCrossrefMeta({ journal: d.journal || d.container_title, volume: d.volume, issue: d.issue, doi: d.doi || doi })
                                } catch { setCrossrefMeta(null); setWinnieResponse('CrossRef lookup unavailable') }
                                setToolLoading(null)
                            }} disabled={toolLoading === 'crossref'}>
                                {toolLoading === 'crossref' ? 'Looking up...' : ' CrossRef DOI'}
                            </button>
                            <button className="atlas-node-detail__explore" style={{ fontSize: 11 }} onClick={() => {
                                setShowCitationOverlay(!showCitationOverlay)
                                if (!showCitationOverlay) {
                                    fetch('/api/citation-graph').then(r => r.json()).then(() => { }).catch(() => { })
                                }
                            }}>
                                {showCitationOverlay ? ' Hide Citation Overlay' : ' Citation Overlay'}
                            </button>
                        </div>

                        {/* CrossRef metadata */}
                        {crossrefMeta && (
                            <div style={{ marginTop: 8 }}>
                                <div className="atlas-node-detail__section-title">CrossRef Metadata</div>
                                <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                                    {crossrefMeta.journal && <div>Journal: {crossrefMeta.journal}</div>}
                                    {crossrefMeta.volume && <div>Volume: {crossrefMeta.volume}, Issue: {crossrefMeta.issue || '—'}</div>}
                                    {crossrefMeta.doi && <div>DOI: {crossrefMeta.doi}</div>}
                                </div>
                            </div>
                        )}

                        {/* Entity extraction results */}
                        {nodeEntities.length > 0 && (
                            <div style={{ marginTop: 8 }}>
                                <div className="atlas-node-detail__section-title">Extracted Entities</div>
                                <div className="atlas-node-detail__topic-tags">
                                    {nodeEntities.slice(0, 8).map(e => <span key={e} className="atlas-node-detail__topic-tag">{e}</span>)}
                                </div>
                            </div>
                        )}

                        {/* Scholar references */}
                        {scholarRefs.length > 0 && (
                            <div style={{ marginTop: 8 }}>
                                <div className="atlas-node-detail__section-title">Scholar Results</div>
                                {scholarRefs.map((r, i) => (
                                    <div key={i} style={{ fontSize: 11, padding: '4px 0', borderBottom: '1px solid var(--border-primary)' }}>
                                        {r.title} {r.year && <span style={{ color: 'var(--text-tertiary)' }}>({r.year})</span>}
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Winnie response */}
                        {winnieResponse && (
                            <div style={{ marginTop: 8, padding: 8, background: 'var(--bg-secondary)', borderRadius: 6, fontSize: 11 }}>
                                {winnieResponse}
                                <button onClick={() => setWinnieResponse(null)} style={{ float: 'right', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)' }}>×</button>
                            </div>
                        )}
                    </aside>
                )}
            </div>
        </div>
    )
}
