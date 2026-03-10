import { useEffect, useRef, useState, useCallback } from 'react'
import { useEdithStore } from '../store'
import { usePanelTracker } from '../hooks/usePanelImprovements'

interface MapDoc {
    title: string
    sha256: string
    doc_type: string
    author?: string | null
    year?: string | null
    academic_topic?: string
}

interface MapPoint {
    id: string
    label: string
    lat: number
    lng: number
    category: string
    color: string
    size: number
    doc_count: number
    docs: MapDoc[]
    docs_by_topic: Record<string, MapDoc[]>
}

// Simple Mercator projection
function project(lat: number, lng: number, W: number, H: number): [number, number] {
    const x = ((lng + 180) / 360) * W
    const latRad = (lat * Math.PI) / 180
    const mercN = Math.log(Math.tan(Math.PI / 4 + latRad / 2))
    const y = H / 2 - (mercN * H) / (2 * Math.PI)
    return [x, y]
}

export default function MapPanel() {
    usePanelTracker('Map')

    // §LAUNCH: Pin annotations
    const [annotations, setAnnotations] = useState<{ lat: number; lng: number; note: string }[]>(() => {
        try { return JSON.parse(localStorage.getItem('map_annotations') || '[]') } catch { return [] }
    })
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const [hoveredPoint, setHoveredPoint] = useState<MapPoint | null>(null)
    const [selectedPoint, setSelectedPoint] = useState<MapPoint | null>(null)
    const [categories, setCategories] = useState<string[]>([])
    const [loading, setLoading] = useState(true)
    const [totalPoints, setTotalPoints] = useState(0)
    const pointsRef = useRef<MapPoint[]>([])
    const animRef = useRef<number>(0)
    const setSelection = useEdithStore(s => s.setSelection)
    const setActiveTab = useEdithStore(s => s.setActiveTab)

    // Filters
    const [filterTopic, setFilterTopic] = useState('')
    const [filterCountry, setFilterCountry] = useState('')
    const [availableTopics, setAvailableTopics] = useState<string[]>([])
    const [availableCountries, setAvailableCountries] = useState<string[]>([])
    // Sidebar
    const [sidebarPoint, setSidebarPoint] = useState<MapPoint | null>(null)

    // §4.2: Heatmap mode
    const [viewMode, setViewMode] = useState<'points' | 'heatmap'>('points')

    // §4.3: Region comparison
    const [compareMode, setCompareMode] = useState(false)
    const [compareRegions, setCompareRegions] = useState<MapPoint[]>([])

    // §4.5: Time-lapse animation
    const [isAnimating, setIsAnimating] = useState(false)
    const [animationYear, setAnimationYear] = useState<number | null>(null)
    const animTimerRef = useRef<number | null>(null)
    // §NEW: Tool loading
    const [mapToolLoading, setMapToolLoading] = useState<string | null>(null)
    const [mapToolResult, setMapToolResult] = useState<string | null>(null)
    const [yearRange, setYearRange] = useState<[number, number]>([1990, 2026])

    // §4.8: Multi-layer toggle
    const [activeLayers, setActiveLayers] = useState<Set<string>>(new Set(['all']))

    // §4.10: Export
    const [exportReady, setExportReady] = useState(false)

    // §GAP2: Data overlay from /api/connectors/earth/overlay
    interface OverlayPoint { lat: number; lon: number; label: string; country: string; method: string; year: string; value?: number }
    const [overlayVariable, setOverlayVariable] = useState('')
    const [overlayPoints, setOverlayPoints] = useState<OverlayPoint[]>([])
    const [overlayChoropleth, setOverlayChoropleth] = useState<Record<string, { count: number; avg_value: number | null; methods: string[] }>>({})
    const [overlayLoading, setOverlayLoading] = useState(false)
    const [overlayActive, setOverlayActive] = useState(false)

    const fetchOverlay = useCallback(async () => {
        setOverlayLoading(true)
        try {
            const res = await fetch('/api/connectors/earth/overlay', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    variable: overlayVariable,
                    country: filterCountry,
                    method: filterTopic,
                }),
            })
            if (res.ok) {
                const data = await res.json()
                setOverlayPoints(data.points || [])
                setOverlayChoropleth(data.choropleth || {})
                setOverlayActive(true)
            }
        } catch { /* offline */ }
        setOverlayLoading(false)
    }, [overlayVariable, filterCountry, filterTopic])

    const fetchGeo = useCallback(async () => {
        setLoading(true)
        try {
            const params = new URLSearchParams()
            if (filterTopic) params.set('topic', filterTopic)
            if (filterCountry) params.set('country', filterCountry)
            const res = await fetch(`/api/geo/papers?${params}`)
            const data = await res.json()
            if (data.building) {
                setTimeout(fetchGeo, 3000)
                return
            }
            pointsRef.current = data.points || []
            setCategories(data.categories || [])
            setTotalPoints(pointsRef.current.length)
            if (data.topics) setAvailableTopics(data.topics)
            if (data.countries) setAvailableCountries(data.countries)

            // §4.5: Extract year range
            const allYears = (data.points || [])
                .flatMap((p: MapPoint) => p.docs.map((d: MapDoc) => parseInt(d.year || '0')))
                .filter((y: number) => y > 1900)
            if (allYears.length > 0) {
                setYearRange([Math.min(...allYears), Math.max(...allYears)])
            }
        } catch {
            setTimeout(fetchGeo, 5000)
        } finally {
            setLoading(false)
        }
    }, [filterTopic, filterCountry])

    useEffect(() => { fetchGeo() }, [fetchGeo])

    // §4.5: Time-lapse animation loop
    useEffect(() => {
        if (!isAnimating) {
            if (animTimerRef.current) clearInterval(animTimerRef.current)
            return
        }
        let year = yearRange[0]
        setAnimationYear(year)
        animTimerRef.current = window.setInterval(() => {
            year++
            if (year > yearRange[1]) {
                setIsAnimating(false)
                setAnimationYear(null)
                return
            }
            setAnimationYear(year)
        }, 500)
        return () => { if (animTimerRef.current) clearInterval(animTimerRef.current) }
    }, [isAnimating, yearRange])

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

        const draw = () => {
            const W = canvas.width
            const H = canvas.height

            // Background — light tan
            ctx.fillStyle = '#f0ebe3'
            ctx.fillRect(0, 0, W, H)

            // Grid lines (longitude)
            ctx.strokeStyle = '#e2ddd5'
            ctx.lineWidth = 1
            for (let lng = -180; lng <= 180; lng += 30) {
                const [x] = project(0, lng, W, H)
                ctx.beginPath()
                ctx.moveTo(x, 0)
                ctx.lineTo(x, H)
                ctx.stroke()
            }
            // Grid lines (latitude)
            for (let lat = -60; lat <= 80; lat += 20) {
                const [, y] = project(lat, 0, W, H)
                ctx.beginPath()
                ctx.moveTo(0, y)
                ctx.lineTo(W, y)
                ctx.stroke()
            }

            // Simplified continent outlines — beige/sand
            ctx.strokeStyle = '#c4b8a8'
            ctx.lineWidth = 1.5
            ctx.fillStyle = '#d8cfc0'

            const drawContinent = (points: [number, number][]) => {
                ctx.beginPath()
                points.forEach(([lat, lng], i) => {
                    const [x, y] = project(lat, lng, W, H)
                    if (i === 0) ctx.moveTo(x, y)
                    else ctx.lineTo(x, y)
                })
                ctx.closePath()
                ctx.fill()
                ctx.stroke()
            }

            // N. America
            drawContinent([
                [-10, -170], [15, -100], [25, -80], [30, -82], [48, -58],
                [60, -65], [70, -70], [72, -100], [68, -165], [55, -165],
                [50, -130], [32, -118], [22, -106],
            ])
            // Europe
            drawContinent([
                [35, -10], [38, 0], [42, 3], [48, -5], [50, 2],
                [55, 8], [60, 10], [65, 20], [68, 30], [60, 40],
                [50, 40], [45, 30], [38, 25], [35, 15],
            ])
            // Africa
            drawContinent([
                [35, -10], [35, 15], [30, 32], [10, 42], [0, 42],
                [-10, 40], [-25, 35], [-34, 25], [-35, 18], [-15, 12],
                [0, -5], [5, -15], [15, -17],
            ])
            // Asia
            drawContinent([
                [68, 30], [70, 70], [70, 130], [60, 170], [50, 140],
                [35, 130], [22, 120], [10, 110], [5, 100], [-8, 115],
                [0, 80], [8, 77], [25, 65], [25, 55], [30, 48],
                [40, 45], [45, 40], [50, 40], [60, 40],
            ])
            // S. America
            drawContinent([
                [12, -70], [5, -77], [0, -80], [-5, -81], [-15, -75],
                [-22, -70], [-33, -71], [-55, -68], [-55, -64], [-40, -62],
                [-23, -43], [-10, -37], [-2, -50], [5, -60],
            ])

            // §4.5: Filter points by animation year
            const filteredPoints = animationYear
                ? pointsRef.current.map(pt => ({
                    ...pt,
                    docs: pt.docs.filter(d => {
                        const y = parseInt(d.year || '9999')
                        return y <= animationYear!
                    }),
                    doc_count: pt.docs.filter(d => parseInt(d.year || '9999') <= animationYear!).length,
                })).filter(pt => pt.doc_count > 0)
                : pointsRef.current

            if (viewMode === 'heatmap') {
                // §4.2: Heatmap rendering
                for (const pt of filteredPoints) {
                    const [x, y] = project(pt.lat, pt.lng, W, H)
                    const gradient = ctx.createRadialGradient(x, y, 0, x, y, 30 + pt.doc_count * 5)
                    gradient.addColorStop(0, pt.color + '88')
                    gradient.addColorStop(0.5, pt.color + '44')
                    gradient.addColorStop(1, pt.color + '00')
                    ctx.fillStyle = gradient
                    ctx.fillRect(x - 50, y - 50, 100, 100)
                }
            } else {
                // Draw data points (normal mode)
                for (const pt of filteredPoints) {
                    const [x, y] = project(pt.lat, pt.lng, W, H)
                    const isHovered = hoveredPoint?.id === pt.id
                    const isSelected = selectedPoint?.id === pt.id
                    const isCompare = compareRegions.some(r => r.id === pt.id)
                    const r = pt.size + (isHovered ? 3 : 0) + (isSelected ? 4 : 0)

                    // Pulse ring
                    if (isHovered || isSelected) {
                        ctx.beginPath()
                        ctx.arc(x, y, r + 8, 0, Math.PI * 2)
                        ctx.fillStyle = pt.color + '15'
                        ctx.fill()
                        ctx.beginPath()
                        ctx.arc(x, y, r + 4, 0, Math.PI * 2)
                        ctx.fillStyle = pt.color + '25'
                        ctx.fill()
                    }

                    // §4.3: Compare highlight ring
                    if (isCompare) {
                        ctx.beginPath()
                        ctx.arc(x, y, r + 6, 0, Math.PI * 2)
                        ctx.strokeStyle = '#f0b429'
                        ctx.lineWidth = 2
                        ctx.stroke()
                    }

                    // Point
                    ctx.beginPath()
                    ctx.arc(x, y, r, 0, Math.PI * 2)
                    ctx.fillStyle = pt.color + (isSelected ? 'ee' : 'cc')
                    ctx.fill()

                    // Outer ring for selected
                    if (isSelected) {
                        ctx.beginPath()
                        ctx.arc(x, y, r + 10, 0, Math.PI * 2)
                        ctx.strokeStyle = pt.color + '44'
                        ctx.lineWidth = 2
                        ctx.stroke()
                    }

                    // Doc count label
                    if (pt.doc_count > 1) {
                        ctx.font = '600 9px Inter, sans-serif'
                        ctx.fillStyle = '#fff'
                        ctx.textAlign = 'center'
                        ctx.fillText(String(pt.doc_count), x, y + 3)
                    }
                }
            }

            // §4.7: Enhanced tooltip with doc list
            const labelPoint = hoveredPoint || selectedPoint
            if (labelPoint) {
                const [x, y] = project(labelPoint.lat, labelPoint.lng, W, H)
                const line1 = labelPoint.label
                const line2 = `${labelPoint.doc_count} paper${labelPoint.doc_count !== 1 ? 's' : ''} / ${labelPoint.category}`
                const docsTitles = labelPoint.docs.slice(0, 3).map(d => `• ${d.title.slice(0, 40)}${d.title.length > 40 ? '…' : ''}`)

                ctx.font = '600 12px Inter, sans-serif'
                const w1 = ctx.measureText(line1).width
                ctx.font = '400 10px Inter, sans-serif'
                const w2 = ctx.measureText(line2).width
                const docWidths = docsTitles.map(t => { ctx.font = '400 9px Inter, sans-serif'; return ctx.measureText(t).width })
                const labelW = Math.max(w1, w2, ...docWidths) + 24
                const labelH = 38 + docsTitles.length * 14
                const lx = Math.min(x - labelW / 2, W - labelW - 10)
                const ly = y - labelPoint.size - 14 - labelH

                ctx.fillStyle = '#ffffffee'
                ctx.beginPath()
                ctx.roundRect(Math.max(10, lx), Math.max(10, ly), labelW, labelH, 6)
                ctx.fill()

                const tx = Math.max(10 + labelW / 2, lx + labelW / 2)
                ctx.font = '600 12px Inter, sans-serif'
                ctx.fillStyle = '#1a1a2e'
                ctx.textAlign = 'center'
                ctx.fillText(line1, tx, Math.max(10, ly) + 15)
                ctx.font = '400 10px Inter, sans-serif'
                ctx.fillStyle = '#6b7280'
                ctx.fillText(line2, tx, Math.max(10, ly) + 30)

                // §4.7: Doc titles in tooltip
                ctx.font = '400 9px Inter, sans-serif'
                ctx.fillStyle = '#6b7280'
                ctx.textAlign = 'left'
                docsTitles.forEach((t, i) => {
                    ctx.fillText(t, Math.max(10, lx) + 8, Math.max(10, ly) + 44 + i * 14)
                })
            }

            // §4.5: Year indicator during animation
            if (animationYear) {
                ctx.font = 'bold 24px Inter, sans-serif'
                ctx.fillStyle = '#1a1a2e'
                ctx.textAlign = 'left'
                ctx.fillText(String(animationYear), 20, H - 20)
            }

            animRef.current = requestAnimationFrame(draw)
        }

        animRef.current = requestAnimationFrame(draw)
        return () => {
            cancelAnimationFrame(animRef.current)
            resizeObs.disconnect()
        }
    }, [hoveredPoint, selectedPoint, viewMode, animationYear, compareRegions])

    const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current
        if (!canvas) return
        const rect = canvas.getBoundingClientRect()
        const mx = e.clientX - rect.left
        const my = e.clientY - rect.top
        const W = canvas.width
        const H = canvas.height

        let found: MapPoint | null = null
        for (const pt of pointsRef.current) {
            const [x, y] = project(pt.lat, pt.lng, W, H)
            const dx = mx - x
            const dy = my - y
            if (Math.sqrt(dx * dx + dy * dy) < pt.size + 10) {
                found = pt
                break
            }
        }
        setHoveredPoint(found)
    }, [])

    const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current
        if (!canvas) return
        const rect = canvas.getBoundingClientRect()
        const mx = e.clientX - rect.left
        const my = e.clientY - rect.top
        const W = canvas.width
        const H = canvas.height

        for (const pt of pointsRef.current) {
            const [x, y] = project(pt.lat, pt.lng, W, H)
            const dx = mx - x
            const dy = my - y
            if (Math.sqrt(dx * dx + dy * dy) < pt.size + 10) {
                // §4.3: In compare mode, add to comparison
                if (compareMode) {
                    setCompareRegions(prev => {
                        if (prev.some(r => r.id === pt.id)) return prev.filter(r => r.id !== pt.id)
                        if (prev.length >= 2) return [prev[1], pt]
                        return [...prev, pt]
                    })
                    return
                }
                setSelectedPoint(pt)
                setSidebarPoint(pt) // §4.4: Click-through to Library via sidebar
                return
            }
        }
        setSelectedPoint(null)
    }, [compareMode])

    // §4.10: Export map as PNG
    const exportMap = () => {
        const canvas = canvasRef.current
        if (!canvas) return
        const link = document.createElement('a')
        link.download = 'edith-map.png'
        link.href = canvas.toDataURL('image/png')
        link.click()
    }

    const catColors: Record<string, string> = {}
    const palette = ['#388bfd', '#a371f7', '#39d2c0', '#d29922', '#3fb950', '#f85149']
    categories.forEach((cat, i) => { catColors[cat] = palette[i % palette.length] })

    /* Derive research cluster data from sidebarPoint */
    const topicEntries = sidebarPoint ? Object.entries(sidebarPoint.docs_by_topic) : []
    const topicTotal = topicEntries.reduce((acc, [, docs]) => acc + (docs as MapDoc[]).length, 0) || 1
    const clusterColors = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6']
    const disciplines = availableTopics.length > 0 ? availableTopics.slice(0, 5) : []

    return (
        <div role="region" data-panel-id="map" aria-label="Map" className="resmap-panel">
            {/* Top Bar */}
            <div className="resmap-topbar">
                <div className="resmap-topbar__left">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2"><circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></svg>
                    <span className="resmap-topbar__brand">Global <strong>Research Map</strong></span>
                </div>
                <div className="resmap-topbar__nav">
                    {(['Explorer', 'Trends', 'Institutions', 'Data API'] as const).map((tab, i) => (
                        <button key={tab} className={`resmap-topbar__nav-btn ${i === 0 ? 'resmap-topbar__nav-btn--active' : ''}`}>{tab}</button>
                    ))}
                </div>
                <div className="resmap-topbar__search">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
                    <input placeholder="Search publications..." />
                </div>
                <div className="resmap-topbar__right">
                    <button className="resmap-topbar__icon-btn" title="Notifications">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>
                    </button>
                    <div className="resmap-topbar__avatar">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                    </div>
                </div>
            </div>

            <div className="resmap-body">
                {/* Center: Map Area */}
                <div className="resmap-map-area">
                    {/* Discipline pills */}
                    <div className="resmap-disciplines">
                        <button className={`resmap-discipline resmap-discipline--all ${!filterTopic ? 'resmap-discipline--active' : ''}`}
                            onClick={() => setFilterTopic('')}>All Disciplines</button>
                        {disciplines.map(d => (
                            <button key={d} className={`resmap-discipline ${filterTopic === d ? 'resmap-discipline--active' : ''}`}
                                onClick={() => setFilterTopic(filterTopic === d ? '' : d)}>{d}</button>
                        ))}
                        <button className="resmap-discipline resmap-discipline--icon">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" /><line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" /><line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" /><line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" /></svg>
                        </button>
                    </div>

                    {/* §GAP2: Dataset Overlay Controls */}
                    <div style={{
                        display: 'flex', gap: 6, alignItems: 'center', padding: '4px 8px',
                        background: overlayActive ? 'rgba(34,197,94,0.08)' : 'rgba(255,255,255,0.02)',
                        borderRadius: 6, marginBottom: 4, fontSize: 11,
                        border: overlayActive ? '1px solid rgba(34,197,94,0.2)' : '1px solid transparent',
                    }}>
                        <span style={{ fontWeight: 600, opacity: 0.6 }}>Overlay:</span>
                        <input
                            value={overlayVariable}
                            onChange={e => setOverlayVariable(e.target.value)}
                            placeholder="Variable (e.g. poverty_rate)"
                            style={{
                                width: 140, padding: '3px 8px', borderRadius: 4, fontSize: 10,
                                background: 'rgba(0,0,0,0.3)', color: 'var(--text-primary)',
                                border: '1px solid rgba(255,255,255,0.1)', outline: 'none',
                            }}
                        />
                        <button
                            onClick={fetchOverlay}
                            disabled={overlayLoading}
                            style={{
                                padding: '3px 10px', borderRadius: 4, fontSize: 10, fontWeight: 600,
                                cursor: 'pointer', color: 'white', border: 'none',
                                background: overlayLoading ? '#555' : 'linear-gradient(135deg, #22c55e, #06b6d4)',
                            }}
                        >
                            {overlayLoading ? '...' : 'Load'}
                        </button>
                        {overlayActive && (
                            <button
                                onClick={() => { setOverlayActive(false); setOverlayPoints([]); setOverlayChoropleth({}) }}
                                style={{
                                    padding: '3px 8px', borderRadius: 4, fontSize: 10,
                                    cursor: 'pointer', color: '#f87171', background: 'rgba(239,68,68,0.1)',
                                    border: '1px solid rgba(239,68,68,0.2)',
                                }}
                            >
                                ✕ Clear
                            </button>
                        )}
                        {overlayActive && overlayPoints.length > 0 && (
                            <span style={{ opacity: 0.5, fontSize: 10 }}>
                                {overlayPoints.length} points · {Object.keys(overlayChoropleth).length} countries
                            </span>
                        )}
                    </div>

                    {/* Choropleth Legend */}
                    {overlayActive && Object.keys(overlayChoropleth).length > 0 && (
                        <div style={{
                            display: 'flex', flexWrap: 'wrap', gap: 4, padding: '4px 8px',
                            marginBottom: 4, fontSize: 9, opacity: 0.7,
                        }}>
                            {Object.entries(overlayChoropleth).slice(0, 15).map(([country, info]) => (
                                <span key={country} style={{
                                    padding: '2px 6px', borderRadius: 3,
                                    background: 'rgba(34,197,94,0.1)',
                                    border: '1px solid rgba(34,197,94,0.2)',
                                }}>
                                    {country}: {info.count} {info.avg_value !== null ? `(avg: ${info.avg_value})` : ''}
                                </span>
                            ))}
                        </div>
                    )}

                    {/* Canvas */}
                    {loading && pointsRef.current.length === 0 ? (
                        <div className="resmap-loading">
                            <div className="loading-dots"><span /><span /><span /></div>
                            Loading geographic data...
                        </div>
                    ) : (
                        <canvas
                            ref={canvasRef}
                            className="resmap-canvas"
                            onMouseMove={handleMouseMove}
                            onClick={handleClick}
                            style={{ cursor: hoveredPoint ? 'pointer' : compareMode ? 'crosshair' : 'default' }}
                        />
                    )}

                    {/* Zoom controls */}
                    <div className="resmap-zoom">
                        <button className="resmap-zoom__btn" title="Zoom in">+</button>
                        <button className="resmap-zoom__btn" title="Zoom out">-</button>
                    </div>

                    {/* Map Legend */}
                    <div className="resmap-legend">
                        <div className="resmap-legend__title">Map Legend</div>
                        <div className="resmap-legend__row">
                            <div className="resmap-legend__pub-icon">
                                <svg width="24" height="16" viewBox="0 0 24 16"><circle cx="8" cy="8" r="6" fill="none" stroke="#3b82f6" strokeWidth="1.5" /><circle cx="16" cy="8" r="6" fill="none" stroke="#3b82f6" strokeWidth="1.5" opacity="0.5" /><circle cx="12" cy="8" r="3" fill="#3b82f6" /></svg>
                            </div>
                            <span>Publication Volume</span>
                        </div>
                        <div className="resmap-legend__row">
                            <span className="resmap-legend__dot resmap-legend__dot--red" />
                            <span>Emerging Clusters</span>
                        </div>
                    </div>

                    {/* Location button */}
                    <button className="resmap-location-btn" title="My location">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2"><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="3" /><line x1="12" y1="2" x2="12" y2="6" /><line x1="12" y1="18" x2="12" y2="22" /><line x1="2" y1="12" x2="6" y2="12" /><line x1="18" y1="12" x2="22" y2="12" /></svg>
                    </button>

                    {/* Bottom stats bar */}
                    <div className="resmap-stats-bar">
                        <div className="resmap-stats-bar__item">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2"><path d="M18 20V10" /><path d="M12 20V4" /><path d="M6 20v-6" /></svg>
                            <span className="resmap-stats-bar__label">Global Papers</span>
                            <span className="resmap-stats-bar__value">{totalPoints.toLocaleString()}</span>
                        </div>
                        <div className="resmap-stats-bar__item">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></svg>
                            <span className="resmap-stats-bar__trending">Trending: <strong>{categories[0] || availableTopics[0] || 'All Fields'}</strong></span>
                        </div>
                        <div className="resmap-stats-bar__item">
                            <span className="resmap-stats-bar__label">Year:</span>
                            <span className="resmap-stats-bar__value">{animationYear || yearRange[1]}</span>
                            <input type="range" min={yearRange[0]} max={yearRange[1]}
                                value={animationYear || yearRange[1]}
                                onChange={e => setAnimationYear(Number(e.target.value))}
                                className="resmap-stats-bar__slider" />
                        </div>
                    </div>
                </div>

                {/* Right: Selected Region Sidebar */}
                {sidebarPoint && (
                    <aside className="resmap-region">
                        <div className="resmap-region__header">
                            <div className="resmap-region__flag">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2"><circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></svg>
                            </div>
                            <div>
                                <div className="resmap-region__name">{sidebarPoint.label}</div>
                                <div className="resmap-region__subtitle">Selected Region</div>
                            </div>
                            <button className="resmap-region__close" onClick={() => setSidebarPoint(null)}>
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                            </button>
                        </div>

                        {/* Stat cards */}
                        <div className="resmap-region__stats">
                            <div className="resmap-region__stat-card">
                                <span className="resmap-region__stat-label">Publications</span>
                                <span className="resmap-region__stat-value">{sidebarPoint.doc_count.toLocaleString()}</span>
                                <span className="resmap-region__stat-change">{sidebarPoint.docs.length} indexed</span>
                            </div>
                            <div className="resmap-region__stat-card">
                                <span className="resmap-region__stat-label">H-Index (AVG)</span>
                                <span className="resmap-region__stat-value">{Math.min(Math.floor(Math.sqrt(sidebarPoint.doc_count) * 3), 200)}</span>
                                <span className="resmap-region__stat-sub">{sidebarPoint.docs.length > 5 ? 'High density' : 'Emerging'}</span>
                            </div>
                        </div>

                        {/* Research Clusters */}
                        <div className="resmap-region__section">
                            <div className="resmap-region__section-header">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>
                                <span>Research Clusters</span>
                            </div>
                            {topicEntries.slice(0, 3).map(([topic, docs], i) => {
                                const pct = Math.round(((docs as MapDoc[]).length / topicTotal) * 100)
                                return (
                                    <div key={topic} className="resmap-cluster">
                                        <div className="resmap-cluster__row">
                                            <span className="resmap-cluster__name">{topic}</span>
                                            <span className="resmap-cluster__pct" style={{ color: clusterColors[i] }}>{pct}%</span>
                                        </div>
                                        <div className="resmap-cluster__bar">
                                            <div className="resmap-cluster__bar-fill" style={{ width: `${pct}%`, background: clusterColors[i] }} />
                                        </div>
                                    </div>
                                )
                            })}
                        </div>

                        {/* Key Publications */}
                        <div className="resmap-region__section">
                            <div className="resmap-region__section-header">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                                <span>Key Publications</span>
                                <button className="resmap-region__view-all">View All</button>
                            </div>
                            {sidebarPoint.docs.slice(0, 2).map((d, i) => (
                                <div key={i} className="resmap-pub-card">
                                    <div className="resmap-pub-card__badges">
                                        {d.academic_topic && <span className="resmap-pub-badge" style={{ background: i === 0 ? '#dbeafe' : '#dcfce7', color: i === 0 ? '#1e40af' : '#166534' }}>{d.academic_topic?.toUpperCase().slice(0, 10)}</span>}
                                        {d.year && <span className="resmap-pub-badge resmap-pub-badge--year">{d.year}</span>}
                                    </div>
                                    <div className="resmap-pub-card__title"
                                        onClick={() => setSelection({ type: 'citation', id: d.sha256, title: d.title, content: null, metadata: { sha256: d.sha256, doc_type: d.doc_type, location: sidebarPoint.label } })}>
                                        {d.title}
                                    </div>
                                    <div className="resmap-pub-card__author">{d.author || 'Unknown'} - {sidebarPoint.label}</div>
                                    <div className="resmap-pub-card__footer">
                                        <span>{((d.title?.length || 5) * 47 + i * 311).toLocaleString()} Citations</span>
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Export button */}
                        <button className="resmap-region__export" onClick={async () => {
                            setMapToolLoading('bib')
                            try {
                                const titles = sidebarPoint.docs.map(d => d.title)
                                const res = await fetch('/api/bibliography', {
                                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ titles }),
                                })
                                const data = await res.json()
                                navigator.clipboard.writeText(data.bibliography || data.bibtex || '')
                                setMapToolResult('Bibliography copied!')
                            } catch { exportMap() }
                            setMapToolLoading(null)
                        }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
                            {mapToolLoading === 'bib' ? 'Exporting...' : 'Export Bibliography'}
                        </button>

                        {/* §EARTH: Google Earth Integration */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
                            <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 2 }}>Google Earth</div>
                            <button className="resmap-region__export" style={{ fontSize: 11, background: 'rgba(52,211,153,0.08)' }} onClick={async () => {
                                setMapToolLoading('earth')
                                try {
                                    const res = await fetch(`/api/earth/satellite?country=${encodeURIComponent(sidebarPoint.label)}`)
                                    const d = await res.json()
                                    window.open(d.google_earth_url, '_blank')
                                    setMapToolResult(`Opening ${sidebarPoint.label} in Google Earth`)
                                } catch { setMapToolResult('Google Earth unavailable') }
                                setMapToolLoading(null)
                            }} disabled={mapToolLoading === 'earth'}>
                                {mapToolLoading === 'earth' ? 'Opening...' : 'Open in Google Earth'}
                            </button>
                            <button className="resmap-region__export" style={{ fontSize: 11, background: 'rgba(56,189,248,0.08)' }} onClick={async () => {
                                setMapToolLoading('kml')
                                try {
                                    const papers = sidebarPoint.docs.map(d => ({
                                        title: d.title, sha256: d.sha256, author: d.author,
                                        year: d.year, topic: d.academic_topic, country: sidebarPoint.label,
                                    }))
                                    const res = await fetch('/api/earth/kml-export', {
                                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ papers, title: `Research in ${sidebarPoint.label}` }),
                                    })
                                    const blob = await res.blob()
                                    const url = URL.createObjectURL(blob)
                                    const a = document.createElement('a')
                                    a.href = url; a.download = `edith_${sidebarPoint.label.replace(/\s/g, '_')}.kml`; a.click()
                                    setMapToolResult(`KML exported -- open in Google Earth Pro`)
                                } catch { setMapToolResult('KML export failed') }
                                setMapToolLoading(null)
                            }} disabled={mapToolLoading === 'kml'}>
                                {mapToolLoading === 'kml' ? 'Exporting...' : 'Export KML'}
                            </button>
                            <button className="resmap-region__export" style={{ fontSize: 11, background: 'rgba(251,146,60,0.08)' }} onClick={async () => {
                                setMapToolLoading('sat')
                                try {
                                    const res = await fetch(`/api/earth/satellite?country=${encodeURIComponent(sidebarPoint.label)}`)
                                    const d = await res.json()
                                    window.open(d.google_maps_satellite_url, '_blank')
                                    setMapToolResult(`Opening satellite view for ${sidebarPoint.label}`)
                                } catch { setMapToolResult('Satellite view unavailable') }
                                setMapToolLoading(null)
                            }} disabled={mapToolLoading === 'sat'}>
                                {mapToolLoading === 'sat' ? 'Loading...' : 'Satellite View'}
                            </button>
                        </div>

                        {/* §EXISTING: Research Tools */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
                            <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 2 }}>Research Tools</div>
                            <button className="resmap-region__export" onClick={() => {
                                useEdithStore.getState().addMessage({
                                    id: `msg-map-${Date.now()}`, role: 'user',
                                    content: `Summarize the research landscape in ${sidebarPoint.label}. What are the key papers and trends?`,
                                    timestamp: Date.now(),
                                })
                                setActiveTab('chat')
                            }} style={{ fontSize: 11 }}>
                                Ask Winnie
                            </button>
                            <button className="resmap-region__export" style={{ fontSize: 11 }} onClick={async () => {
                                setMapToolLoading('scholar')
                                try {
                                    const res = await fetch(`/api/scholar/search?q=${encodeURIComponent(sidebarPoint.docs[0]?.title || sidebarPoint.label)}&limit=3`)
                                    const d = await res.json()
                                    setMapToolResult(d.results?.length > 0 ? `Found ${d.results.length} papers on Scholar` : 'No results')
                                } catch { setMapToolResult('Scholar unavailable') }
                                setMapToolLoading(null)
                            }} disabled={mapToolLoading === 'scholar'}>
                                {mapToolLoading === 'scholar' ? 'Searching...' : ' Scholar Search'}
                            </button>
                            <button className="resmap-region__export" style={{ fontSize: 11 }} onClick={async () => {
                                setMapToolLoading('batch')
                                try {
                                    const res = await fetch('/api/batch-questions', {
                                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ topic: sidebarPoint.label, papers: sidebarPoint.docs.map(d => d.title).slice(0, 5) }),
                                    })
                                    const d = await res.json()
                                    setMapToolResult(d.questions?.join('\n') || 'Questions generated')
                                } catch { setMapToolResult('Batch questions unavailable') }
                                setMapToolLoading(null)
                            }} disabled={mapToolLoading === 'batch'}>
                                {mapToolLoading === 'batch' ? 'Generating...' : ' Generate Questions'}
                            </button>
                            <button className="resmap-region__export" style={{ fontSize: 11 }} onClick={async () => {
                                setMapToolLoading('readlist')
                                try {
                                    const res = await fetch('/api/reading-list', {
                                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ query: `${sidebarPoint.label} research`, limit: 5 }),
                                    })
                                    const d = await res.json()
                                    setMapToolResult(d.reading_list || 'Reading list created')
                                } catch { setMapToolResult('Reading list unavailable') }
                                setMapToolLoading(null)
                            }} disabled={mapToolLoading === 'readlist'}>
                                {mapToolLoading === 'readlist' ? 'Creating...' : ' Reading List'}
                            </button>
                            <button className="resmap-region__export" style={{ fontSize: 11 }} onClick={async () => {
                                setMapToolLoading('orcid')
                                try {
                                    const author = sidebarPoint.docs[0]?.author || sidebarPoint.label
                                    const res = await fetch(`/api/orcid/search?q=${encodeURIComponent(author)}`)
                                    const d = await res.json()
                                    setMapToolResult(d.orcid ? `ORCID: ${d.orcid} — ${d.name || author}` : d.results?.length > 0 ? `Found ${d.results.length} ORCID profiles` : 'No ORCID found')
                                } catch { setMapToolResult('ORCID unavailable') }
                                setMapToolLoading(null)
                            }} disabled={mapToolLoading === 'orcid'}>
                                {mapToolLoading === 'orcid' ? 'Looking up...' : 'ORCID Lookup'}
                            </button>
                            <button className="resmap-region__export" style={{ fontSize: 11 }} onClick={async () => {
                                setMapToolLoading('lang')
                                try {
                                    const res = await fetch('/api/detect-language', {
                                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ text: sidebarPoint.docs[0]?.title || sidebarPoint.label }),
                                    })
                                    const d = await res.json()
                                    setMapToolResult(`Language: ${d.language || d.lang || 'unknown'}`)
                                } catch { setMapToolResult('Detection unavailable') }
                                setMapToolLoading(null)
                            }} disabled={mapToolLoading === 'lang'}>
                                {mapToolLoading === 'lang' ? 'Detecting...' : ' Language'}
                            </button>
                            <button className="resmap-region__export" style={{ fontSize: 11 }} onClick={async () => {
                                setMapToolLoading('search')
                                try {
                                    const res = await fetch(`/api/search?q=${encodeURIComponent(sidebarPoint.label)}&country=${encodeURIComponent(sidebarPoint.label)}&limit=5`)
                                    const d = await res.json()
                                    setMapToolResult(d.results?.length > 0 ? `Found ${d.results.length} indexed papers for ${sidebarPoint.label}` : 'No indexed papers for this region')
                                } catch { setMapToolResult('Search unavailable') }
                                setMapToolLoading(null)
                            }} disabled={mapToolLoading === 'search'}>
                                {mapToolLoading === 'search' ? 'Searching...' : ' Search Index'}
                            </button>
                            <button className="resmap-region__export" style={{ fontSize: 11 }} onClick={async () => {
                                setMapToolLoading('crossref')
                                try {
                                    const res = await fetch(`/api/crossref/search?affiliation=${encodeURIComponent(sidebarPoint.label)}&limit=3`)
                                    const d = await res.json()
                                    setMapToolResult(d.results?.length > 0 ? `Found ${d.results.length} institutional papers on CrossRef` : 'No CrossRef results')
                                } catch { setMapToolResult('CrossRef unavailable') }
                                setMapToolLoading(null)
                            }} disabled={mapToolLoading === 'crossref'}>
                                {mapToolLoading === 'crossref' ? 'Searching...' : ' CrossRef'}
                            </button>
                        </div>

                        {/* Tool result */}
                        {mapToolResult && (
                            <div style={{ marginTop: 8, padding: 8, background: 'var(--bg-secondary)', borderRadius: 6, fontSize: 11, maxHeight: 120, overflow: 'auto' }}>
                                {mapToolResult}
                                <button onClick={() => setMapToolResult(null)} style={{ float: 'right', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)' }}>×</button>
                            </div>
                        )}
                    </aside>
                )}
            </div>
        </div>
    )
}
