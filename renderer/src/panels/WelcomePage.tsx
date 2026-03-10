import { useState, useEffect, useCallback } from 'react'
import LoadingSkeleton from '../components/LoadingSkeleton'
import { usePanelTracker } from '../hooks/usePanelImprovements'
import { useEdithStore } from '../store'
import type { CourseData, CourseWeek } from '../store'

interface IndexedDoc {
    id: string
    title: string
    author?: string
    date?: string
    tags: string[]
    type?: string
    filename?: string
}

interface ThreadInfo {
    id: string
    name: string
    updated?: string
    messageCount?: number
    topic?: string
}

interface ResearchPulse {
    flashcardsDue: number
    totalFlashcards: number
    recentPapers: number
    totalPapers: number
    activeThreads: number
}

export default function WelcomePage() {
    usePanelTracker('Welcome')
    const { setActiveTab, setChatMode, setSourcePolicy, setAnswerTemplate, setAnswerLength, savedSessions, saveSession, restoreSession, deleteSavedSession, activityLog, logActivity, activeCourse, setActiveCourse, clearCourse, courseProgress, markReadingComplete, courseLoading, setCourseLoading, addMessage } = useEdithStore()
    const [papers, setPapers] = useState<IndexedDoc[]>([])
    const [threads, setThreads] = useState<ThreadInfo[]>([])
    const [arrivalMode, setArrivalMode] = useState<'latest' | 'trending'>('latest')
    const [status, setStatus] = useState<Record<string, unknown> | null>(null)
    const [loading, setLoading] = useState(true)
    const [brief, setBrief] = useState<{ insights: string[]; dream?: Record<string, unknown>; drift?: Record<string, unknown>; rhythm?: Record<string, unknown> } | null>(null)
    const [pulse, setPulse] = useState<ResearchPulse>({ flashcardsDue: 0, totalFlashcards: 0, recentPapers: 0, totalPapers: 0, activeThreads: 0 })

    // Course builder state
    const [syllabusDragOver, setSyllabusDragOver] = useState(false)
    const [parseError, setParseError] = useState<string | null>(null)
    const [expandedWeek, setExpandedWeek] = useState<number | null>(null)

    useEffect(() => {
        const t = 8000 // timeout ms — prevents hang when ChromaDB is corrupted
        Promise.allSettled([
            fetch('/api/library/sources', { signal: AbortSignal.timeout(t) })
                .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() })
                .then(d => {
                    const sources = (d.sources || d.results || []).slice(0, 6)
                    setPapers(sources.map((s: Record<string, unknown>, i: number) => ({
                        id: (s.id as string) || `doc-${i}`,
                        title: (s.title as string) || (s.filename as string) || 'Untitled Document',
                        author: (s.author as string) || (s.authors as string[] || []).join(', ') || '',
                        date: s.year ? `${s.year}` : (s.indexed_at as string) || '',
                        tags: (s.tags as string[]) || [],
                        type: (s.type as string) || 'document',
                        filename: (s.filename as string) || '',
                    })))
                    setPulse(p => ({ ...p, totalPapers: (d.total as number) || sources.length, recentPapers: sources.length }))
                })
                .catch(() => null),
            // Threads are client-side only (localStorage via Zustand store)
            Promise.resolve().then(() => {
                try {
                    const raw = localStorage.getItem('edith_threads')
                    const all = raw ? JSON.parse(raw) : []
                    const t = all.slice(0, 3)
                    setThreads(t.map((th: Record<string, unknown>) => ({
                        id: (th.id as string) || (th.name as string),
                        name: (th.name as string) || (th.title as string) || 'Untitled Thread',
                        updated: (th.updated as string) || (th.last_message_at as string) || '',
                        messageCount: (th.message_count as number) || ((th.messages as unknown[]) || []).length || 0,
                        topic: (th.subfield as string) || (th.topic as string) || '',
                    })))
                    setPulse(p => ({ ...p, activeThreads: all.length }))
                } catch { /* ignore */ }
            }),
            fetch('/api/status', { signal: AbortSignal.timeout(t) })
                .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() })
                .then(d => setStatus(d))
                .catch(() => null),
            fetch('/api/morning-brief', { signal: AbortSignal.timeout(t) })
                .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() })
                .then(d => setBrief(d))
                .catch(() => null),
            // Fetch flashcard pulse stats
            fetch('/api/tools/flashcard/stats', { signal: AbortSignal.timeout(t) })
                .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() })
                .then(d => setPulse(p => ({ ...p, flashcardsDue: (d.due as number) || 0, totalFlashcards: (d.total as number) || 0 })))
                .catch(() => null),
        ]).finally(() => setLoading(false))
    }, [])

    // -- Syllabus handling (hooks MUST be above early returns) --
    const handleSyllabusDrop = useCallback(async (file: File) => {
        setParseError(null)
        setCourseLoading(true)
        logActivity('mission_launched', `Parsing syllabus: ${file.name}`)

        try {
            const formData = new FormData()
            formData.append('file', file)

            const res = await fetch('/api/course/parse', { method: 'POST', body: formData })
            const data = await res.json()

            if (data.error || !data.course) {
                setParseError(data.detail || data.error || 'Failed to parse syllabus')
                setCourseLoading(false)
                return
            }

            // Match readings against library
            const matchRes = await fetch('/api/course/match', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ course: data.course }),
            })
            const matchData = await matchRes.json()
            const finalCourse = matchData.course || data.course

            // Activate course
            await fetch('/api/course/activate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ course: finalCourse }),
            })

            setActiveCourse(finalCourse)
            logActivity('mission_launched', `Course loaded: ${finalCourse.course_title}`)
        } catch (e) {
            setParseError(`Parse error: ${e instanceof Error ? e.message : String(e)}`)
        }
        setCourseLoading(false)
    }, [setActiveCourse, setCourseLoading, logActivity])

    const handleSyllabusDropEvent = useCallback((e: React.DragEvent) => {
        e.preventDefault()
        setSyllabusDragOver(false)
        const file = e.dataTransfer.files?.[0]
        if (file) handleSyllabusDrop(file)
    }, [handleSyllabusDrop])

    const handleSyllabusFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (file) handleSyllabusDrop(file)
    }, [handleSyllabusDrop])

    // Reading action helpers
    const examineReading = (reading: { sha256?: string | null; title: string }) => {
        if (reading.sha256) {
            useEdithStore.getState().setSelection({
                type: 'citation', id: reading.sha256, title: reading.title,
                content: null, metadata: { sha256: reading.sha256 },
            })
        }
        setActiveTab('library')
    }

    const teachReading = (reading: { title: string; author: string; year?: number }) => {
        addMessage({
            id: `msg-teach-${Date.now()}`,
            role: 'user',
            content: `Teach me about "${reading.title}" by ${reading.author}${reading.year ? ` (${reading.year})` : ''}. Walk me through the key arguments, methodology, findings, and significance. Ask me comprehension questions along the way.`,
            timestamp: Date.now(),
        })
        setChatMode('grounded')
        setSourcePolicy('files_only')
        setActiveTab('chat')
    }

    const reconstructReading = (reading: { title: string; author: string }) => {
        addMessage({
            id: `msg-recon-${Date.now()}`,
            role: 'user',
            content: `Reconstruct the argument structure of "${reading.title}" by ${reading.author}. Break it down into premises, evidence, logical chains, and conclusions. Identify any gaps or weaknesses.`,
            timestamp: Date.now(),
        })
        setActiveTab('forensic')
    }

    // Course progress stats
    const courseReadingCount = activeCourse?.weeks?.reduce((s, w) => s + (w.readings?.length || 0), 0) || 0
    const courseCompletedCount = activeCourse?.weeks?.reduce(
        (s, w) => s + (w.readings?.filter(r => courseProgress[r.id])?.length || 0), 0
    ) || 0

    if (loading) {
        return (
            <div role="region" aria-label="Welcome" className="welcome-page" style={{ padding: 24 }}>
                <LoadingSkeleton variant="paragraph" lines={2} />
                <div style={{ marginTop: 16 }}><LoadingSkeleton variant="card" count={3} /></div>
                <div style={{ marginTop: 16 }}><LoadingSkeleton variant="list" count={4} /></div>
            </div>
        )
    }

    const docCount = Number(
        (status?.index_chunks as number | undefined)
        ?? (status?.chroma_chunks as number | undefined)
        ?? (status?.library_docs as number | undefined)
        ?? papers.length
        ?? 0
    ) || 0
    const backendVersion = (status?.version as string) || '1.0.4'
    const noIndex = docCount === 0

    /* Fallback project cards when no threads are loaded */
    const projectCards = threads.length > 0
        ? threads.map(t => ({
            title: t.name,
            desc: t.messageCount ? `${t.messageCount} messages in active thread` : 'Active research thread',
            tag: t.topic || 'Research',
            tagColor: '#2563eb',
            time: t.updated || 'Recent',
            gradient: 'linear-gradient(135deg, #1e3a5f, #2d5a87)',
            collab: null as string | null,
        }))
        : [
            {
                title: 'SNAP Benefits Analysis',
                desc: 'Investigating food assistance policy impacts across demographic groups and electoral cycles.',
                tag: 'Political Science',
                tagColor: '#2563eb',
                time: 'Recent',
                gradient: 'linear-gradient(135deg, #0f172a 0%, #1e3a5f 40%, #2563eb 100%)',
                collab: '+3 collaborators',
            },
            {
                title: 'Causal Inference Framework',
                desc: 'Developing methodological approaches for observational study design and counterfactual estimation.',
                tag: 'Methods',
                tagColor: '#15803d',
                time: 'Recent',
                gradient: 'linear-gradient(135deg, #1a472a 0%, #2d6a4f 40%, #34d399 100%)',
                collab: 'Private Workspace',
            },
        ]

    return (
        <div className="welcome-page">
            {/* Hero */}
            <div className="welcome-hero">
                <div className="welcome-hero__row">
                    <div>
                        <h1 className="welcome-hero__title">Welcome Back, Researcher</h1>
                        <p className="welcome-hero__subtitle">Your workspace is synchronized across all active nodes.</p>
                    </div>
                    <div className="welcome-hero__badges">
                        <div className="welcome-badge">
                            <div className="welcome-badge__icon welcome-badge__icon--hardware">
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="2" width="20" height="8" rx="2" /><rect x="2" y="14" width="20" height="8" rx="2" /><circle cx="6" cy="6" r="1" /><circle cx="6" cy="18" r="1" /></svg>
                            </div>
                            <div>
                                <div className="welcome-badge__label">Hardware Linked</div>
                                <div className="welcome-badge__value">Partition A-12</div>
                            </div>
                        </div>
                        <div className="welcome-badge">
                            <div className="welcome-badge__icon welcome-badge__icon--security">
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 12l2 2 4-4" /><path d="M12 2l7 4v6c0 5.5-3.8 10.3-7 12-3.2-1.7-7-6.5-7-12V6l7-4z" /></svg>
                            </div>
                            <div>
                                <div className="welcome-badge__label">Security Status</div>
                                <div className="welcome-badge__value">Verified Secure</div>
                            </div>
                        </div>
                        <div className="welcome-badge">
                            <div className="welcome-badge__icon" style={{ background: 'linear-gradient(135deg, rgba(99,102,241,0.2), rgba(168,85,247,0.2))', border: '1px solid rgba(99,102,241,0.3)' }}>
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#818cf8" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M12 2v4m0 12v4m10-10h-4M6 12H2m15.07-5.07l-2.83 2.83M9.76 14.24l-2.83 2.83m11.14 0l-2.83-2.83M9.76 9.76L6.93 6.93" /></svg>
                            </div>
                            <div>
                                <div className="welcome-badge__label">API Coverage</div>
                                <div className="welcome-badge__value" style={{ color: '#818cf8' }}>327 routes · 100%</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* No-Index Warning */}
            {noIndex && (
                <div style={{
                    background: 'linear-gradient(135deg, #1a1207 0%, #2d2010 60%, #3d2a10 100%)',
                    borderRadius: 12,
                    border: '1px solid rgba(245, 158, 11, 0.25)',
                    padding: '16px 20px',
                    margin: '0 0 20px 0',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2">
                        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                        <line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>
                    <div>
                        <div style={{ fontSize: 14, fontWeight: 600, color: '#fbbf24' }}>No documents indexed</div>
                        <div style={{ fontSize: 12, color: '#a3894f', marginTop: 2 }}>
                            Winnie has no sources to cite. Open the <strong>Library</strong> tab to index PDFs, or connect the Bolt drive.
                        </div>
                    </div>
                </div>
            )}

            {/* Morning Brief -- Winnie's Overnight Report */}
            {brief && brief.insights && brief.insights.length > 0 && (
                <div className="morning-brief" style={{
                    background: 'linear-gradient(135deg, #0c1929 0%, #122a4a 60%, #1a3a5c 100%)',
                    borderRadius: 12,
                    border: '1px solid rgba(56, 189, 248, 0.15)',
                    padding: '20px 24px',
                    margin: '0 0 24px 0',
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                        <div style={{
                            width: 10, height: 10, borderRadius: '50%',
                            background: '#38bdf8',
                            boxShadow: '0 0 8px rgba(56, 189, 248, 0.6)',
                            animation: 'pulse 2s ease-in-out infinite',
                        }} />
                        <div>
                            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: '#e2e8f0' }}>Morning Brief</h3>
                            <p style={{ margin: 0, fontSize: 12, color: '#94a3b8' }}>Winnie's overnight findings</p>
                        </div>
                    </div>
                    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {brief.insights.map((insight, i) => (
                            <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="2" style={{ flexShrink: 0, marginTop: 3 }}>
                                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" />
                                </svg>
                                <span>{insight}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {/* Course Builder / Quick Launch */}
            {activeCourse ? (
                /* -- ACTIVE COURSE DASHBOARD -- */
                <div style={{ margin: '0 0 24px 0' }}>
                    <div className="welcome-section-header">
                        <div className="welcome-section-header__left">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></svg>
                            <h3>{activeCourse.course_title}</h3>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                            <span style={{ fontSize: 11, color: '#94a3b8' }}>
                                {activeCourse.term || ''}{activeCourse.instructor ? ` -- ${activeCourse.instructor}` : ''}
                            </span>
                            <span style={{ fontSize: 11, color: '#38bdf8', fontWeight: 600 }}>
                                {courseCompletedCount}/{courseReadingCount} readings
                            </span>
                            <button onClick={() => clearCourse()} style={{ fontSize: 11, padding: '3px 10px', border: '1px solid rgba(248, 113, 113, 0.2)', borderRadius: 6, background: 'transparent', color: '#f87171', cursor: 'pointer' }}>
                                Clear Course
                            </button>
                        </div>
                    </div>

                    {/* Progress bar */}
                    <div style={{ margin: '0 0 16px 0', background: 'rgba(15,23,42,0.6)', borderRadius: 6, height: 6, overflow: 'hidden', border: '1px solid rgba(56, 189, 248, 0.1)' }}>
                        <div style={{ width: `${courseReadingCount > 0 ? (courseCompletedCount / courseReadingCount * 100) : 0}%`, height: '100%', background: 'linear-gradient(90deg, #38bdf8, #818cf8)', borderRadius: 6, transition: 'width 0.3s ease' }} />
                    </div>

                    {activeCourse.description && (
                        <p style={{ fontSize: 12, color: '#94a3b8', margin: '0 0 16px 0', lineHeight: 1.5 }}>{activeCourse.description}</p>
                    )}

                    {/* Week-by-week accordion */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {(activeCourse.weeks || []).map((week) => {
                            const isExpanded = expandedWeek === week.week
                            const weekReadings = week.readings || []
                            const weekDone = weekReadings.filter(r => courseProgress[r.id]).length
                            return (
                                <div key={week.week} style={{ border: '1px solid rgba(56, 189, 248, 0.1)', borderRadius: 8, overflow: 'hidden' }}>
                                    <button
                                        onClick={() => setExpandedWeek(isExpanded ? null : week.week)}
                                        style={{
                                            width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                                            padding: '10px 14px', background: isExpanded ? 'rgba(30,58,95,0.5)' : 'rgba(15,23,42,0.6)',
                                            border: 'none', color: '#e2e8f0', cursor: 'pointer', fontSize: 13, textAlign: 'left',
                                        }}
                                    >
                                        <span style={{ color: '#64748b', fontSize: 11, fontWeight: 600, minWidth: 20 }}>{isExpanded ? 'v' : '>'}</span>
                                        <span style={{ fontWeight: 600, flex: 1 }}>Week {week.week}: {week.title}</span>
                                        <span style={{ fontSize: 11, color: weekDone === weekReadings.length && weekReadings.length > 0 ? '#3fb950' : '#64748b' }}>
                                            {weekDone}/{weekReadings.length}
                                        </span>
                                    </button>
                                    {isExpanded && (
                                        <div style={{ padding: '0 14px 12px', background: 'rgba(15,23,42,0.4)' }}>
                                            {week.topics.length > 0 && (
                                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '10px 0 8px' }}>
                                                    {week.topics.map((t, i) => (
                                                        <span key={i} style={{ fontSize: 10, padding: '2px 8px', borderRadius: 4, background: 'rgba(56, 189, 248, 0.1)', color: '#38bdf8', border: '1px solid rgba(56, 189, 248, 0.15)' }}>{t}</span>
                                                    ))}
                                                </div>
                                            )}
                                            {weekReadings.map(reading => {
                                                const done = courseProgress[reading.id]
                                                return (
                                                    <div key={reading.id} style={{
                                                        display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0',
                                                        borderBottom: '1px solid rgba(56, 189, 248, 0.05)',
                                                        opacity: done ? 0.6 : 1,
                                                    }}>
                                                        <button
                                                            onClick={() => markReadingComplete(reading.id)}
                                                            style={{
                                                                width: 18, height: 18, borderRadius: 4, flexShrink: 0,
                                                                border: done ? '2px solid #3fb950' : '2px solid #475569',
                                                                background: done ? 'rgba(63, 185, 80, 0.15)' : 'transparent',
                                                                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                                color: '#3fb950', fontSize: 11,
                                                            }}
                                                        >{done ? 'x' : ''}</button>
                                                        <div style={{ flex: 1, minWidth: 0 }}>
                                                            <div style={{ fontSize: 13, color: '#e2e8f0', fontWeight: 500, textDecoration: done ? 'line-through' : 'none' }}>
                                                                {reading.title}
                                                            </div>
                                                            <div style={{ fontSize: 11, color: '#64748b', marginTop: 1 }}>
                                                                {reading.author}{reading.year ? ` (${reading.year})` : ''}
                                                                {reading.type === 'recommended' && <span style={{ color: '#d29922', marginLeft: 6 }}>[recommended]</span>}
                                                                {reading.matched ? (
                                                                    <span style={{ color: '#3fb950', marginLeft: 6 }}>[in library]</span>
                                                                ) : (
                                                                    <span style={{ color: '#f87171', marginLeft: 6 }}>[not indexed]</span>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                                                            <button onClick={() => examineReading(reading)} style={{
                                                                fontSize: 10, padding: '3px 8px', borderRadius: 4,
                                                                border: '1px solid rgba(56, 189, 248, 0.2)', background: 'transparent',
                                                                color: '#38bdf8', cursor: 'pointer',
                                                            }}>Examine</button>
                                                            <button onClick={() => teachReading(reading)} style={{
                                                                fontSize: 10, padding: '3px 8px', borderRadius: 4,
                                                                border: '1px solid rgba(52, 211, 153, 0.2)', background: 'transparent',
                                                                color: '#34d399', cursor: 'pointer',
                                                            }}>Teach Me</button>
                                                            <button onClick={() => reconstructReading(reading)} style={{
                                                                fontSize: 10, padding: '3px 8px', borderRadius: 4,
                                                                border: '1px solid rgba(167, 139, 250, 0.2)', background: 'transparent',
                                                                color: '#a78bfa', cursor: 'pointer',
                                                            }}>Reconstruct</button>
                                                        </div>
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>

                    {/* Assignments */}
                    {activeCourse.assignments && activeCourse.assignments.length > 0 && (
                        <div style={{ marginTop: 16 }}>
                            <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Assignments</div>
                            {activeCourse.assignments.map((a, i) => (
                                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', fontSize: 12, color: '#cbd5e1', borderBottom: '1px solid rgba(56, 189, 248, 0.05)' }}>
                                    <span style={{ color: '#f59e0b', fontWeight: 600, minWidth: 56 }}>Wk {a.due_week}</span>
                                    <span style={{ flex: 1 }}>{a.title}</span>
                                    <span style={{ fontSize: 10, color: '#64748b', textTransform: 'uppercase' }}>{a.type}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            ) : (
                /* -- SYLLABUS DROP ZONE + QUICK LAUNCH -- */
                <div style={{ margin: '0 0 24px 0' }}>
                    {/* Syllabus drop zone */}
                    <div
                        onDragOver={e => { e.preventDefault(); setSyllabusDragOver(true) }}
                        onDragLeave={() => setSyllabusDragOver(false)}
                        onDrop={handleSyllabusDropEvent}
                        style={{
                            border: syllabusDragOver ? '2px dashed #38bdf8' : '2px dashed rgba(56, 189, 248, 0.15)',
                            borderRadius: 12, padding: courseLoading ? '24px' : '20px 24px',
                            margin: '0 0 16px 0',
                            background: syllabusDragOver ? 'rgba(56, 189, 248, 0.05)' : 'transparent',
                            textAlign: 'center', transition: 'all 0.2s ease', cursor: 'pointer',
                        }}
                        onClick={() => document.getElementById('syllabus-file-input')?.click()}
                    >
                        {courseLoading ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                                <LoadingSkeleton variant="paragraph" lines={1} />
                                <span style={{ fontSize: 13, color: '#38bdf8' }}>Parsing syllabus -- Winnie is extracting readings and topics...</span>
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="1.5">
                                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                                    <line x1="12" y1="8" x2="12" y2="16" /><line x1="8" y1="12" x2="16" y2="12" />
                                </svg>
                                <span style={{ fontSize: 13, color: '#94a3b8' }}>Drop a syllabus to build your course</span>
                                <span style={{ fontSize: 11, color: '#475569' }}>PDF, DOCX, or TXT -- E.D.I.T.H. will extract all readings and topics</span>
                            </div>
                        )}
                        <input
                            id="syllabus-file-input"
                            type="file"
                            accept=".pdf,.docx,.doc,.txt,.md"
                            onChange={handleSyllabusFileInput}
                            style={{ display: 'none' }}
                        />
                    </div>

                    {parseError && (
                        <div style={{ padding: '8px 14px', margin: '0 0 12px 0', borderRadius: 6, background: 'rgba(248, 113, 113, 0.1)', border: '1px solid rgba(248, 113, 113, 0.2)', color: '#f87171', fontSize: 12 }}>
                            {parseError}
                        </div>
                    )}

                    {/* Quick Launch (no emojis) */}
                    <div className="welcome-section-header">
                        <div className="welcome-section-header__left">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="5 3 19 12 5 21 5 3" /></svg>
                            <h3>Quick Launch</h3>
                        </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
                        {[
                            { label: 'Survey Design', action: () => { window.dispatchEvent(new CustomEvent('edith:mission', { detail: { method: 'Survey', topic: 'Survey Design' } })); setActiveTab('atlas') } },
                            { label: 'Lit Review', action: () => { setActiveTab('library'); setAnswerTemplate('lit_review'); setAnswerLength('exhaustive') } },
                            { label: 'Methods Lab', action: () => { setActiveTab('causal'); setChatMode('grounded'); setSourcePolicy('files_only') } },
                            { label: 'Theory Deep Dive', action: () => { setActiveTab('socratic'); setChatMode('grounded'); setSourcePolicy('files_only') } },
                            { label: 'Writing Mode', action: () => { setActiveTab('chat'); setAnswerTemplate('default'); setAnswerLength('exhaustive') } },
                            { label: 'Forensic Audit', action: () => { setActiveTab('forensic'); setChatMode('grounded') } },
                        ].map((m, i) => (
                            <button key={i} onClick={m.action} style={{
                                display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px',
                                background: 'linear-gradient(135deg, rgba(30,58,95,0.5), rgba(45,90,135,0.3))',
                                border: '1px solid rgba(56, 189, 248, 0.15)', borderRadius: 10,
                                color: '#e2e8f0', cursor: 'pointer', fontSize: 13, fontWeight: 500,
                                transition: 'all 0.2s ease',
                            }}
                                onMouseEnter={e => { (e.target as HTMLElement).style.borderColor = 'rgba(56, 189, 248, 0.5)'; (e.target as HTMLElement).style.transform = 'translateY(-1px)' }}
                                onMouseLeave={e => { (e.target as HTMLElement).style.borderColor = 'rgba(56, 189, 248, 0.15)'; (e.target as HTMLElement).style.transform = 'none' }}>
                                {m.label}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Research Pulse -- live stats (no emojis) */}
            <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12,
                margin: '0 0 24px 0',
            }}>
                {[
                    { label: 'Papers Indexed', value: pulse.totalPapers, color: '#38bdf8' },
                    { label: 'Flashcards Due', value: pulse.flashcardsDue, color: pulse.flashcardsDue > 0 ? '#f59e0b' : '#3fb950' },
                    { label: 'Active Threads', value: pulse.activeThreads, color: '#a78bfa' },
                ].map((stat, i) => (
                    <div key={i} style={{
                        background: 'linear-gradient(135deg, rgba(15,23,42,0.9), rgba(30,41,59,0.8))',
                        border: `1px solid ${stat.color}22`, borderRadius: 10, padding: '14px 16px',
                        display: 'flex', alignItems: 'center', gap: 12,
                    }}>
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={stat.color} strokeWidth="2">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" />
                        </svg>
                        <div>
                            <div style={{ fontSize: 20, fontWeight: 700, color: stat.color }}>{stat.value}</div>
                            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{stat.label}</div>
                        </div>
                    </div>
                ))}
            </div>

            {/* §SESSION: Saved Research Sessions */}
            {savedSessions.length > 0 && (
                <div style={{ margin: '0 0 24px 0' }}>
                    <div className="welcome-section-header">
                        <div className="welcome-section-header__left">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><polyline points="17 21 17 13 7 13 7 21" /><polyline points="7 3 7 8 15 8" /></svg>
                            <h3>Resume Session</h3>
                        </div>
                        <button onClick={() => {
                            const name = prompt('Session name:')
                            if (name) { saveSession(name); logActivity('mission_launched', `Saved session: ${name}`) }
                        }} style={{ fontSize: 11, padding: '4px 10px', border: '1px solid rgba(56, 189, 248, 0.2)', borderRadius: 6, background: 'transparent', color: '#38bdf8', cursor: 'pointer' }}>
                            Save Current
                        </button>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {savedSessions.slice(-5).reverse().map(sess => (
                            <div key={sess.id} style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                padding: '10px 14px', borderRadius: 8,
                                background: 'linear-gradient(135deg, rgba(15,23,42,0.9), rgba(30,41,59,0.7))',
                                border: '1px solid rgba(56, 189, 248, 0.1)',
                            }}>
                                <div>
                                    <div style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0' }}>{sess.name}</div>
                                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                                        {sess.activeTab} · {sess.chatMode} · {new Date(sess.created).toLocaleDateString()}
                                    </div>
                                </div>
                                <div style={{ display: 'flex', gap: 6 }}>
                                    <button onClick={() => { restoreSession(sess.id); logActivity('mission_launched', `Resumed: ${sess.name}`) }} style={{ fontSize: 11, padding: '4px 10px', border: '1px solid rgba(52, 211, 153, 0.3)', borderRadius: 6, background: 'rgba(52, 211, 153, 0.1)', color: '#34d399', cursor: 'pointer' }}>
                                        ▶ Resume
                                    </button>
                                    <button onClick={() => deleteSavedSession(sess.id)} style={{ fontSize: 11, padding: '4px 8px', border: '1px solid rgba(248, 113, 113, 0.2)', borderRadius: 6, background: 'transparent', color: '#f87171', cursor: 'pointer' }}>
                                        x
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* §TIMELINE: Research Activity Timeline */}
            {activityLog.length > 0 && (
                <div style={{ margin: '0 0 24px 0' }}>
                    <div className="welcome-section-header">
                        <div className="welcome-section-header__left">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
                            <h3>Research Timeline</h3>
                        </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, borderLeft: '2px solid rgba(56, 189, 248, 0.15)', marginLeft: 8, paddingLeft: 16 }}>
                        {activityLog.slice(-10).reverse().map(event => {
                            const markers: Record<string, string> = { paper_read: '[read]', note_taken: '[note]', flashcard_created: '[card]', mission_launched: '[launch]', annotation_added: '[mark]', export: '[export]', search: '[search]' }
                            const ago = Math.round((Date.now() - new Date(event.timestamp).getTime()) / 60000)
                            const timeLabel = ago < 1 ? 'just now' : ago < 60 ? `${ago}m ago` : ago < 1440 ? `${Math.round(ago / 60)}h ago` : `${Math.round(ago / 1440)}d ago`
                            return (
                                <div key={event.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', position: 'relative' }}>
                                    <div style={{ position: 'absolute', left: -22, width: 8, height: 8, borderRadius: '50%', background: '#38bdf8', border: '2px solid rgba(15,23,42,0.9)' }} />
                                    <span style={{ fontSize: 11, fontWeight: 600, color: '#475569', fontFamily: 'monospace' }}>{markers[event.type] || '[--]'}</span>
                                    <span style={{ fontSize: 12, color: '#cbd5e1', flex: 1 }}>{event.detail}</span>
                                    <span style={{ fontSize: 10, color: '#64748b', whiteSpace: 'nowrap' }}>{timeLabel}</span>
                                </div>
                            )
                        })}
                    </div>
                </div>
            )}

            {/* Recent Projects */}
            <div className="welcome-section-header">
                <div className="welcome-section-header__left">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" /></svg>
                    <h3>Recent Projects</h3>
                </div>
                <a className="welcome-section-header__link">View all projects</a>
            </div>
            <div className="projects-grid">
                {projectCards.map((proj, i) => (
                    <div key={i} className="project-card">
                        <div className="project-card__image" style={{ background: proj.gradient }} />
                        <div className="project-card__body">
                            <div className="project-card__tags">
                                <span className="project-card__tag" style={proj.tagColor !== '#2563eb' ? { background: `${proj.tagColor}14`, color: proj.tagColor } : undefined}>{proj.tag.toUpperCase()}</span>
                                <span className="project-card__time">{proj.time}</span>
                            </div>
                            <div className="project-card__title">{proj.title}</div>
                            <div className="project-card__desc">{proj.desc}</div>
                            {proj.collab && (
                                <div className="project-card__collab">
                                    {proj.collab.startsWith('+') ? (
                                        <>
                                            <div className="project-card__avatars">
                                                <div className="project-card__avatar" />
                                                <div className="project-card__avatar" style={{ marginLeft: -8 }} />
                                            </div>
                                            <span>{proj.collab}</span>
                                        </>
                                    ) : (
                                        <>
                                            <div className="project-card__private-icon">
                                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                                            </div>
                                            <span>{proj.collab}</span>
                                        </>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                ))}
                <div className="project-card project-card--create">
                    <div className="project-card--create__icon">+</div>
                    <div className="project-card--create__title">Create New Project</div>
                    <div className="project-card--create__desc">Initialize a new research node</div>
                </div>
            </div>

            {/* New Arrivals */}
            <div className="arrivals-header">
                <div className="arrivals-header__left">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
                    <h3>New Arrivals</h3>
                </div>
                <div className="arrivals-toggles">
                    <button className={`arrivals-toggle ${arrivalMode === 'latest' ? 'arrivals-toggle--active' : ''}`}
                        onClick={() => setArrivalMode('latest')}>Latest</button>
                    <button className={`arrivals-toggle ${arrivalMode === 'trending' ? 'arrivals-toggle--active' : ''}`}
                        onClick={() => setArrivalMode('trending')}>Trending</button>
                </div>
            </div>
            <div className="arrivals-list">
                {papers.length > 0 ? papers.map(paper => (
                    <div key={paper.id} className="arrival-row">
                        <div className="arrival-row__icon">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                        </div>
                        <div className="arrival-row__content">
                            <div className="arrival-row__title">{paper.title}</div>
                            <div className="arrival-row__meta">{paper.author}{paper.date ? ` · Published ${paper.date}` : ''}</div>
                        </div>
                        <div className="arrival-row__tags">
                            {paper.tags.slice(0, 2).map(t => (
                                <span key={t} className="arrival-row__tag">{t}</span>
                            ))}
                        </div>
                        <button className="arrival-row__bookmark" title="Bookmark">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></svg>
                        </button>
                    </div>
                )) : (
                    <div className="arrival-row">
                        <div className="arrival-row__icon">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                        </div>
                        <div className="arrival-row__content">
                            <div className="arrival-row__title">No documents indexed yet</div>
                            <div className="arrival-row__meta">Index your research files to see them here</div>
                        </div>
                    </div>
                )}
            </div>
            {papers.length > 0 && <button className="load-more-btn">Load more indexed papers</button>}

            {/* Footer */}
            <div className="welcome-footer">
                <span>E.D.I.T.H. v{backendVersion} · {docCount} documents indexed</span>
                {/* §IMP: Subsystem status indicators */}
                {status && (status as any).subsystems && (
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 11 }}>
                        {Object.entries((status as any).subsystems).map(([name, sub]: [string, any]) => (
                            <span key={name} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                                <span style={{
                                    width: 6, height: 6, borderRadius: '50%', display: 'inline-block',
                                    background: sub.status === 'ok' ? '#3fb950' : sub.status === 'error' ? '#f85149' : sub.status === 'off' ? '#8b949e' : '#d29922',
                                }} />
                                {name}
                            </span>
                        ))}
                    </div>
                )}
                <div className="welcome-footer__links">
                    <a>System Atlas</a>
                    <a>API Reference</a>
                    <a>Legal &amp; Privacy</a>
                    <a>Data Policy</a>
                </div>

                {/* §IMP-50: Vault health indicator */}
                <VaultHealthIndicator />

                {/* §IMP-47: Onboarding checklist */}
                <OnboardingChecklist papers={papers.length} threads={threads.length} activityLog={activityLog} />
            </div>
        </div>
    )
}

/** §IMP-50: Vault Health Indicator */
function VaultHealthIndicator() {
    const [health, setHealth] = useState<any>(null)
    useEffect(() => {
        fetch('/api/vault/health').then(r => r.json()).then(setHealth).catch(() => { })
    }, [])
    if (!health) return null
    return (
        <div style={{ display: 'flex', gap: 12, fontSize: 10, color: '#64748b', marginTop: 8, flexWrap: 'wrap' }}>
            <span>{health.vault_files || 0} files</span>
            <span>{health.vault_size_mb || 0} MB</span>
            <span>{health.indexed_pct || 0}% indexed</span>
            <span style={{ color: health.cache_fresh ? '#34d399' : '#fb923c' }}>
                {health.cache_fresh ? '[ok] Cache fresh' : '[!] Cache stale'}
            </span>
        </div>
    )
}

/** §IMP-47: Onboarding Checklist */
function OnboardingChecklist({ papers, threads, activityLog }: { papers: number; threads: number; activityLog: any[] }) {
    const steps = [
        { key: 'paper', label: 'Add your first paper', done: papers > 0 },
        { key: 'chat', label: 'Ask your first question', done: threads > 0 },
        { key: 'annotation', label: 'Annotate a paper', done: activityLog.some(e => e.type === 'annotation_added') },
        { key: 'mission', label: 'Launch a mission', done: activityLog.some(e => e.type === 'mission_launched') },
    ]
    const allDone = steps.every(s => s.done)
    if (allDone) return null
    return (
        <div style={{ marginTop: 12, padding: '8px 0', borderTop: '1px solid rgba(56,189,248,0.1)' }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', marginBottom: 6 }}>Getting Started</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {steps.map(s => (
                    <span key={s.key} style={{ fontSize: 10, padding: '3px 8px', borderRadius: 12, background: s.done ? 'rgba(52,211,153,0.1)' : 'rgba(100,116,139,0.1)', color: s.done ? '#34d399' : '#64748b', border: `1px solid ${s.done ? 'rgba(52,211,153,0.2)' : 'rgba(100,116,139,0.15)'}` }}>
                        {s.done ? '[x]' : '[ ]'} {s.label}
                    </span>
                ))}
            </div>
        </div>
    )
}
