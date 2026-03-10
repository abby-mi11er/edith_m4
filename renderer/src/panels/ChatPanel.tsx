import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import { useEdithStore, ChatMessage, Source } from '../store'
import { useTrackpadZoom } from '../hooks/useGestureEngine'
import { emitSuggestions, appendSuggestion, type Suggestion } from '../components/SuggestionsBar'

// §4.0: Markdown rendering config — all instances use these plugins
const remarkPluginSet = [remarkGfm, remarkMath]
const rehypePluginSet = [rehypeKatex]

let msgIdCounter = 0

const DEFAULT_CARDS = [
    { icon: 'S', label: 'SNAP', desc: 'Food assistance', query: 'What is SNAP and how does it work?' },
    { icon: 'V', label: 'Voting', desc: 'Electoral systems', query: 'Compare first-past-the-post with proportional representation' },
    { icon: 'IR', label: 'IR Theory', desc: 'Bargaining model', query: 'Explain the bargaining model of war' },
    { icon: 'M', label: 'Methods', desc: 'Causal inference', query: 'What is difference-in-differences?' },
]

/* Coverage stoplight: green ≥ 0.5, amber 0.2-0.5, red < 0.2 */
function coverageClass(c: number | undefined): string {
    if (c === undefined) return ''
    if (c >= 0.5) return 'coverage--green'
    if (c >= 0.2) return 'coverage--amber'
    return 'coverage--red'
}

/* §1.2: Citation confidence color based on score */
function confidenceClass(score: number): string {
    if (score >= 0.8) return 'citation-badge--high'
    if (score >= 0.5) return 'citation-badge--medium'
    return 'citation-badge--low'
}

/* §1.3: Generate follow-up questions from response context */
function generateFollowUps(content: string, sources?: Source[]): string[] {
    const suggestions: string[] = []
    // Extract key topics from the response
    const topics = content.match(/\b[A-Z][a-z]+(?:\s[A-Z][a-z]+)+/g) || []
    const uniqueTopics = [...new Set(topics)].slice(0, 3)

    if (uniqueTopics.length > 0) {
        suggestions.push(`What are the criticisms of ${uniqueTopics[0]}?`)
    }
    if (uniqueTopics.length > 1) {
        suggestions.push(`How does ${uniqueTopics[0]} compare to ${uniqueTopics[1]}?`)
    }
    if (sources && sources.length > 0) {
        const topSource = sources[0]
        if (topSource.author) {
            suggestions.push(`What other work has ${topSource.author} published on this topic?`)
        }
    }
    // Fallback follow-ups
    if (suggestions.length === 0) {
        suggestions.push('Can you elaborate on this further?')
        suggestions.push('What are the key debates around this topic?')
    }
    return suggestions.slice(0, 3)
}

/* §1.5: Format citations for clipboard */
function formatCitationForClipboard(content: string, sources: Source[], format: 'apa' | 'latex'): string {
    let text = content.replace(/\[S(\d+)\]/g, (_, num) => {
        const idx = parseInt(num, 10) - 1
        const src = sources[idx]
        if (!src) return `[${num}]`
        if (format === 'latex') {
            const key = (src.author || 'Unknown').split(/\s/)[0].toLowerCase() + (src.year || '')
            return `\\cite{${key}}`
        }
        return `(${src.author || 'Unknown'}, ${src.year || 'n.d.'})`
    })

    if (format === 'apa' && sources.length > 0) {
        text += '\n\nReferences\n'
        sources.forEach((s, i) => {
            text += `${s.author || 'Unknown'}. (${s.year || 'n.d.'}). ${s.title}.\n`
        })
    }
    return text
}

export function ChatPanel() {
    const {
        messages, isLoading, addMessage, updateMessage, setLoading,
        setSelection, addPinnedSource, backendConnected,
        chatMode, sourcePolicy, setActiveTab,
        answerLength, setAnswerLength, answerTemplate, setAnswerTemplate,
        selectedModel,
        streamingStage, setStreamingStage, stageLog, addStageLog, clearStageLog,
        verifyMode,
    } = useEdithStore()
    const messagesEndRef = useRef<HTMLDivElement>(null)
    const messagesViewportRef = useRef<HTMLDivElement>(null)
    const shouldStickToBottomRef = useRef(true)
    const inputRef = useRef<HTMLTextAreaElement>(null)
    const [input, setInput] = useState('')
    const [welcomeCards, setWelcomeCards] = useState(DEFAULT_CARDS)
    const [expandedEvidence, setExpandedEvidence] = useState<Record<string, boolean>>({})
    const [feedback, setFeedback] = useState<Record<string, 'up' | 'down'>>({})
    const [correctionInput, setCorrectionInput] = useState<Record<string, string>>({})
    const [showCorrection, setShowCorrection] = useState<Record<string, boolean>>({})

    // §1.6: Hover preview state
    const [hoverSource, setHoverSource] = useState<{ source: Source; x: number; y: number } | null>(null)
    const hoverTimeoutRef = useRef<number | null>(null)

    // §1.9: Coverage breakdown
    const [showCoverageBreakdown, setShowCoverageBreakdown] = useState<Record<string, boolean>>({})

    // §1.10: Voice input
    const [isRecording, setIsRecording] = useState(false)
    const recognitionRef = useRef<ReturnType<typeof Object> | null>(null) // eslint-disable-line -- SpeechRecognition browser API

    // §1.11: Abort controller for stopping generation
    const abortControllerRef = useRef<AbortController | null>(null)

    // §1.4: Message threading/branching
    const [branchPoints, setBranchPoints] = useState<Record<string, string[]>>({})

    // §1.8: Model comparison mode
    const [comparisonMode, setComparisonMode] = useState(false)

    // §1.5: Copy format
    const [copyFormat, setCopyFormat] = useState<Record<string, 'apa' | 'latex' | null>>({})

    // Intelligent Lasso: text selection floating menu
    const [lassoPos, setLassoPos] = useState<{ x: number; y: number; text: string } | null>(null)

    // §NEW: Paragraph confidence bands from /api/paragraph-confidence
    const [paraConfidence, setParaConfidence] = useState<Record<string, { text: string; confidence: string; level: string }[]>>({})
    // §NEW: Source contradictions from /api/contradictions
    const [contradictions, setContradictions] = useState<Record<string, any[]>>({})
    // §NEW: Stale source warnings from /api/source-freshness
    const [staleWarnings, setStaleWarnings] = useState<Record<string, any[]>>({})
    // §NEW: Index stats from /api/doctor
    const [indexStats, setIndexStats] = useState<{ chunks: number; docs: number } | null>(null)
    // §NEW: Logic-Trace SSE events
    const [logicTraceEvents, setLogicTraceEvents] = useState<{ stage: string; detail: string; progress: number }[]>([])
    // §NEW: Generating tools
    const [generating, setGenerating] = useState<'litreview' | 'design' | 'diary' | null>(null)

    // §IMP-4: Follow-up question suggestions
    const [followups, setFollowups] = useState<string[]>([])
    // §IMP-2: Debate detection flag
    const [debateFlag, setDebateFlag] = useState<{ msgId: string; titles: string[] } | null>(null)
    // §IMP-46: Keyboard shortcuts overlay
    const [showShortcuts, setShowShortcuts] = useState(false)

    // §AGENTIC: Intent classification + proactive suggestions
    const [classifiedIntent, setClassifiedIntent] = useState<{ intent: string; confidence: number; description: string; pipeline: string[] } | null>(null)
    const [proactiveSuggestions, setProactiveSuggestions] = useState<string[]>([])
    const {
        zoom: chatZoom,
        zoomPercent: chatZoomPercent,
        onTrackpadWheel: handleTrackpadZoom,
        zoomIn: zoomChatIn,
        zoomOut: zoomChatOut,
        resetZoom: resetChatZoom,
    } = useTrackpadZoom({
        storageKey: 'edith_chat_zoom',
        min: 0.85,
        max: 1.35,
        step: 0.05,
        wheelFactor: 0.0016,
        initial: 1,
    })
    const chatZoomStyle = useMemo<React.CSSProperties>(() => ({
        ['--chat-zoom' as string]: chatZoom,
    }), [chatZoom])

    // §AGENTIC: Fetch proactive suggestions on mount
    useEffect(() => {
        if (!backendConnected) return
        fetch('/api/agent/suggestions')
            .then(r => r.ok ? r.json() : null)
            .then(d => {
                if (d?.suggestions?.length > 0) setProactiveSuggestions(d.suggestions.slice(0, 3))
            })
            .catch(() => { })
    }, [backendConnected])

    // §IMP-46: Toggle shortcuts with ? key
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (e.key === '?' && !e.ctrlKey && !e.metaKey && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
                setShowShortcuts(p => !p)
            }
        }
        window.addEventListener('keydown', handler)
        return () => window.removeEventListener('keydown', handler)
    }, [])
    const [generatedContent, setGeneratedContent] = useState<string | null>(null)
    // §NEW: Export format menu
    const [showExportMenu, setShowExportMenu] = useState<string | null>(null)
    // §NEW: Sidebar mini-input
    const [sidebarInput, setSidebarInput] = useState('')

    // Word export
    const handleWordExport = useCallback(async () => {
        try {
            const content = messages.filter(m => m.role === 'assistant').map(m => m.content).join('\n\n---\n\n')
            const resp = await fetch('/api/export/word', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ content, title: 'Edith Research Export' }),
            })
            if (resp.ok) {
                const blob = await resp.blob()
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = 'edith_export.docx'
                a.click()
                URL.revokeObjectURL(url)
            }
        } catch { /* offline fallback */ }
    }, [messages])

    // Fetch dynamic welcome cards from backend
    useEffect(() => {
        if (!backendConnected) return
        // Try quick-prompts first, fall back to search
        fetch('/api/quick-prompts')
            .then(r => r.ok ? r.json() : null)
            .then(data => {
                if (data?.prompts?.length > 0) {
                    setWelcomeCards(data.prompts.slice(0, 4).map((p: any) => ({
                        icon: p.icon || 'Q',
                        label: p.label || p.title || 'Prompt',
                        desc: p.desc || p.description || '',
                        query: p.query || p.text || '',
                    })))
                    return
                }
                // Fall back to search-based cards
                return fetch('/api/search?q=&limit=4').then(r => r.ok ? r.json() : null)
            })
            .then(data => {
                if (data?.results?.length > 0) {
                    const dynamic = data.results.slice(0, 4).map((r: Record<string, string>, i: number) => ({
                        icon: ['Doc', 'Data', 'Ref', 'Lab'][i] || 'Doc',
                        label: (r.title || '').slice(0, 20),
                        desc: (r.academic_topic || r.doc_type || 'Document').slice(0, 30),
                        query: `Tell me about ${r.title || 'this document'}`,
                    }))
                    setWelcomeCards(dynamic)
                }
            })
            .catch(() => { })
    }, [backendConnected])

    // §NEW: Fetch live index stats — falls back to /api/library when doctor returns 0
    useEffect(() => {
        fetch('/api/doctor').then(r => r.json()).then(d => {
            const chunks = d.index_chunks || 0
            const docs = d.library_docs || 0
            if (chunks > 0 || docs > 0) {
                setIndexStats({ chunks, docs })
            } else {
                fetch('/api/library').then(r => r.json()).then(lib => {
                    const libDocs = lib.total || lib.docs?.length || 0
                    setIndexStats({ chunks: libDocs, docs: libDocs })
                }).catch(() => setIndexStats({ chunks: 0, docs: 0 }))
            }
        }).catch(() => { })
    }, [])

    // §NEW: Logic-Trace SSE — §FIX F1: reconnects on error with backoff
    useEffect(() => {
        if (!backendConnected) return
        let es: EventSource
        let retryTimeout: ReturnType<typeof setTimeout>
        const connect = () => {
            es = new EventSource('/api/trust/logic-trace')
            es.onmessage = (e) => {
                try {
                    const data = JSON.parse(e.data)
                    if (data.stage) setLogicTraceEvents(prev => [...prev.slice(-9), data])
                } catch { /* parse error */ }
            }
            es.onerror = () => {
                es.close()
                retryTimeout = setTimeout(connect, 3000) // §FIX F1: reconnect after 3s
            }
        }
        connect()
        return () => { es?.close(); clearTimeout(retryTimeout) }
    }, [backendConnected])

    // §NEW: Diary auto-log on each new assistant message
    useEffect(() => {
        const last = messages[messages.length - 1]
        if (last?.role === 'assistant' && last.content && last.content.length > 50) {
            const prev = messages[messages.length - 2]
            fetch('/api/diary', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title: `Chat: ${(prev?.content || 'Session').slice(0, 60)}`, content: last.content.slice(0, 500), tags: ['auto-diary', 'chat'] }),
            }).catch(() => { })
        }
    }, [messages.length])

    // §NEW: Literature Review generator
    const generateLitReview = useCallback(async () => {
        setGenerating('litreview')
        setGeneratedContent(null)
        try {
            const context = messages.filter(m => m.role === 'assistant').map(m => m.content).join('\n').slice(0, 3000)
            const res = await fetch('/api/literature-review', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query: [...messages].reverse().find((m: ChatMessage) => m.role === 'user')?.content || 'research', context }),
            })
            const data = await res.json()
            setGeneratedContent(data.review || data.content || 'No review generated.')
        } catch { setGeneratedContent('Failed to generate. Try again.') }
        setGenerating(null)
    }, [messages])

    // §NEW: Research Design generator
    const generateDesign = useCallback(async () => {
        setGenerating('design')
        setGeneratedContent(null)
        try {
            const res = await fetch('/api/research-design', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query: [...messages].reverse().find((m: ChatMessage) => m.role === 'user')?.content || 'research' }),
            })
            const data = await res.json()
            setGeneratedContent(data.design || data.content || 'No design generated.')
        } catch { setGeneratedContent('Failed to generate. Try again.') }
        setGenerating(null)
    }, [messages])

    // §NEW: Export to LaTeX
    const handleLatexExport = useCallback(async () => {
        try {
            const content = messages.filter(m => m.role === 'assistant').map(m => m.content).join('\n\n')
            const resp = await fetch('/api/export/latex', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ content, title: 'Edith Research Export' }),
            })
            if (resp.ok) {
                const blob = await resp.blob()
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url; a.download = 'edith_export.tex'; a.click()
                URL.revokeObjectURL(url)
            }
        } catch { /* offline fallback */ }
    }, [messages])

    // §NEW: Export to Notion
    const handleNotionExport = useCallback(async () => {
        try {
            const content = messages.filter(m => m.role === 'assistant').map(m => m.content).join('\n\n')
            await fetch('/api/export/notion', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ content, title: 'Edith Research Export' }),
            })
        } catch { /* offline fallback */ }
    }, [messages])


    const isNearBottom = useCallback(() => {
        const el = messagesViewportRef.current
        if (!el) return true
        const remaining = el.scrollHeight - el.scrollTop - el.clientHeight
        return remaining < 120
    }, [])

    const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
        const el = messagesViewportRef.current
        if (el) {
            el.scrollTo({ top: el.scrollHeight, behavior })
            return
        }
        messagesEndRef.current?.scrollIntoView({ behavior })
    }, [])

    useEffect(() => {
        if (shouldStickToBottomRef.current) {
            scrollToBottom(isLoading ? 'auto' : 'smooth')
        }
    }, [messages, scrollToBottom, isLoading])

    const handleMessagesScroll = useCallback(() => {
        shouldStickToBottomRef.current = isNearBottom()
    }, [isNearBottom])

    const handleCanvasWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
        // Keep pinch-to-zoom handling, but otherwise rely on native scrolling.
        // Manual wheel hijacking was causing clunky/blocked trackpad scroll in chat.
        handleTrackpadZoom(e)
    }, [handleTrackpadZoom])

    // Auto-resize textarea
    const handleInputChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setInput(e.target.value)
        const el = e.target
        el.style.height = 'auto'
        el.style.height = Math.min(el.scrollHeight, 200) + 'px'
    }, [])

    const stopGeneration = useCallback(() => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort()
            abortControllerRef.current = null
            setLoading(false)
            // Add a "Stopped" message or just end the stream
            const lastMsg = messages[messages.length - 1]
            if (lastMsg && lastMsg.role === 'assistant' && lastMsg.content === '') {
                updateMessage(lastMsg.id, { content: '*(Stopped)*' })
            }
        }
    }, [messages, setLoading, updateMessage])

    const send = useCallback(async () => {
        const text = input.trim()
        if (!text || isLoading) return

        // Clear stage log for new generation
        clearStageLog()
        setStreamingStage('routing')

        const userMsg: ChatMessage = {
            id: `msg-${++msgIdCounter}`,
            role: 'user',
            content: text,
            timestamp: Date.now()
        }

        shouldStickToBottomRef.current = true
        addMessage(userMsg)
        setInput('')
        // Reset textarea height
        if (inputRef.current) inputRef.current.style.height = 'auto'
        setLoading(true)

        // §AGENTIC: Classify intent before streaming (non-blocking)
        setClassifiedIntent(null)
        fetch('/api/intent/classify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: text }),
        }).then(r => r.ok ? r.json() : null).then(d => {
            if (d?.intent) {
                setClassifiedIntent(d)
                addStageLog(`Intent: ${d.description || d.intent} (${Math.round((d.confidence || 0) * 100)}%)`)
            }
        }).catch(() => { })

        // §AGENTIC: Report context to agent
        fetch('/api/agent/context', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ session_id: 'chat', active_panel: 'chat', query: text }),
        }).catch(() => { })

        // Stage labels for streaming progress
        const stageLabels: Record<string, string> = {
            routing: 'Routing query…',
            retrieving: 'Searching sources…',
            retrieved: 'Sources found',
            cache_hit: 'Cache hit',
            discovering: 'Running discovery…',
            thinking: 'Planning answer…',
            generating: 'Writing…',
            generating_local: 'Generating locally…',
            generating_gemini: 'Generating with Gemini…',
            committee: 'Committee deliberating…',
            auditing: 'Verifying citations…',
            claude_review: 'Reviewing with Claude…',
            perplexity_verify: 'Fact-checking…',
            suggestions: 'Generating suggestions…',
        }

        // Create a placeholder assistant message for streaming
        const streamMsgId = `msg-${++msgIdCounter}`
        const streamMsg: ChatMessage = {
            id: streamMsgId,
            role: 'assistant',
            content: '',
            timestamp: Date.now(),
            usedModel: '',
            sourceCount: 0,
            policyMode: sourcePolicy,
        }

        try {
            // Build full conversation history for multi-turn context
            const allMessages = [...messages, userMsg]
            const historyForBackend = allMessages
                .filter(m => m.role === 'user' || m.role === 'assistant')
                .slice(-10)
                .map(m => ({ role: m.role, content: m.content }))

            const controller = new AbortController()
            abortControllerRef.current = controller

            // Guard: never send ft: or gpt- model IDs to Gemini backend
            const safeModel = selectedModel.startsWith('ft:') || selectedModel.startsWith('gpt-')
                ? 'gemini-2.5-flash'
                : selectedModel

            const resp = await fetch('/chat/stream', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({
                    messages: historyForBackend,
                    model: safeModel,
                    temperature: 0.1,
                    mode: chatMode,
                    source_policy: sourcePolicy,
                    answer_length: answerLength,
                    template: answerTemplate,
                })
            })

            if (!resp.ok || !resp.body) {
                // Fallback to non-streaming endpoint
                const fallbackResp = await fetch('/chat', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        messages: historyForBackend,
                        model: 'gemini-2.5-flash',
                        temperature: 0.1,
                        mode: chatMode,
                        source_policy: sourcePolicy,
                        answer_length: answerLength,
                        template: answerTemplate,
                    })
                })
                const data = await fallbackResp.json()
                addMessage({
                    ...streamMsg,
                    content: data.answer || data.content || 'No response received.',
                    usedModel: data.used_model || 'gemini-2.5-flash',
                })
                return
            }

            // Add the placeholder message ONCE — all subsequent updates use updateMessage
            addMessage(streamMsg)

            const reader = resp.body.getReader()
            const decoder = new TextDecoder()
            let buffer = ''
            let streamedContent = ''

            while (true) {
                const { done, value } = await reader.read()
                if (done) break

                buffer += decoder.decode(value, { stream: true })
                const lines = buffer.split('\n')
                buffer = lines.pop() || ''

                let currentEvent = ''
                for (const line of lines) {
                    if (line.startsWith('event: ')) {
                        currentEvent = line.slice(7).trim()
                    } else if (line.startsWith('data: ') && currentEvent) {
                        try {
                            const data = JSON.parse(line.slice(6))

                            if (currentEvent === 'stage') {
                                const label = stageLabels[data.stage] || data.stage
                                const stageKey = String(data.stage || '') as 'idle' | 'routing' | 'retrieving' | 'grounding' | 'synthesizing' | 'correcting'
                                setStreamingStage(stageKey)
                                addStageLog(`${label}`)
                                // Only update content if we have actual streamed text;
                                // stage labels are shown in the Logic Trace UI, not as message content
                                if (streamedContent) {
                                    updateMessage(streamMsgId, { content: streamedContent })
                                }
                            } else if (currentEvent === 'chunk') {
                                streamedContent += data.text
                                updateMessage(streamMsgId, {
                                    content: streamedContent,
                                })
                            } else if (currentEvent === 'corrected') {
                                streamedContent = data.text
                                updateMessage(streamMsgId, {
                                    content: streamedContent,
                                })
                            } else if (currentEvent === 'error') {
                                const errMessage = data.message || data.error || 'Generation failed.'
                                streamedContent = `Error: ${errMessage}`
                                updateMessage(streamMsgId, {
                                    content: streamedContent,
                                })
                                addStageLog(`Error: ${errMessage}`)
                            } else if (currentEvent === 'done') {
                                const finalSources: Source[] = (data.sources || []).map((s: Record<string, unknown>) => ({
                                    title: s.title || '',
                                    uri: s.uri || s.rel_path || '',
                                    snippet: s.snippet || '',
                                    source_type: s.source_type || 'file',
                                    rel_path: s.rel_path || '',
                                    file_name: s.file_name || '',
                                    sha256: s.sha256 || '',
                                    chunk: s.chunk ?? 0,
                                    page: s.page ?? null,
                                    section_heading: s.section_heading || '',
                                    tier: s.tier ?? null,
                                    doc_type: s.doc_type ?? null,
                                    author: s.author ?? null,
                                    year: s.year ?? null,
                                    score: s.score ?? 0,
                                    vector_score: s.vector_score ?? null,
                                    bm25_score: s.bm25_score ?? null,
                                    academic_topic: s.academic_topic ?? null,
                                }))

                                // Parse audit status from SSE data
                                const audit = data.audit || {}
                                let auditStatus: 'clean' | 'failed' | 'skipped' | 'unavailable' = 'skipped'
                                if (audit.is_clean === true) auditStatus = 'clean'
                                else if (audit.error === 'audit_failed' || audit.error === 'Audit unavailable') auditStatus = 'unavailable'
                                else if (audit.is_clean === false) auditStatus = 'failed'

                                updateMessage(streamMsgId, {
                                    content: data.content || streamedContent,
                                    sources: finalSources,
                                    usedModel: data.used_model || 'gemini-2.5-flash',
                                    sourceCount: finalSources.length,
                                    citationCoverage: data.citation_coverage,
                                    noEvidence: data.no_evidence || false,
                                    auditStatus,
                                    retrievalConfidence: data.retrieval_confidence || 'none',
                                    confidence: data.confidence || undefined,
                                    methodSuggestion: data.method_suggestion || null,
                                })
                            } else if (currentEvent === 'metabolic') {
                                // Fix 5: Broadcast metabolic data for NeuralHudPanel
                                window.dispatchEvent(new CustomEvent('edith:metabolic', { detail: data }))
                            }
                        } catch { /* ignore parse errors */ }
                        currentEvent = ''
                    }
                }
            }
        } catch (err: unknown) {
            if (err instanceof DOMException && err.name === 'AbortError') {
                console.log('Generation aborted')
                return
            }
            // If placeholder was already added, update it; otherwise add error
            const hasPlaceholder = useEdithStore.getState().messages.some(m => m.id === streamMsgId)
            const errorContent = `Error: ${err instanceof Error ? (err as Error).message : 'Connection failed'}. Make sure the backend is running on port 8001.`
            if (hasPlaceholder) {
                updateMessage(streamMsgId, { content: errorContent })
            } else {
                addMessage({ id: streamMsgId, role: 'assistant', content: errorContent, timestamp: Date.now() })
            }
        } finally {
            abortControllerRef.current = null
            setLoading(false)
            setStreamingStage('idle')

            // §NEW: After stream ends, fetch paragraph confidence + contradictions
            const lastMsg = useEdithStore.getState().messages.find(m => m.id === streamMsgId)
            if (lastMsg && lastMsg.content && lastMsg.sources && lastMsg.sources.length > 0) {
                // Paragraph confidence
                fetch('/api/paragraph-confidence', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ answer: lastMsg.content, sources: lastMsg.sources }),
                }).then(r => r.json()).then(d => {
                    if (d.paragraphs) setParaConfidence(prev => ({ ...prev, [streamMsgId]: d.paragraphs }))
                }).catch(() => { })
                // Contradiction detection
                fetch('/api/contradictions', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sources: lastMsg.sources }),
                }).then(r => r.json()).then(d => {
                    if (d.contradictions?.length > 0) setContradictions(prev => ({ ...prev, [streamMsgId]: d.contradictions }))
                }).catch(() => { })
                // Source freshness
                const userQ = messages.find(m => m.role === 'user' && m.timestamp && m.timestamp < (lastMsg.timestamp || Infinity))
                fetch('/api/source-freshness', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ query: userQ?.content || '', sources: lastMsg.sources }),
                }).then(r => r.json()).then(d => {
                    if (d.stale_sources?.length > 0) setStaleWarnings(prev => ({ ...prev, [streamMsgId]: d.stale_sources }))
                }).catch(() => { })

                // §IMPROVEMENT 4: Auto-generate spaced rep cards from Q&A
                const userQ2 = messages.find(m => m.role === 'user' && m.timestamp && m.timestamp < (lastMsg.timestamp || Infinity))
                if (userQ2 && lastMsg.content.length > 100) {
                    fetch('/api/tools/flashcard', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            question: userQ2.content,
                            answer: lastMsg.content.slice(0, 500),
                            source: lastMsg.sources?.[0]?.title || '',
                        }),
                    }).catch(() => { })
                }

                // §IMPROVEMENT 2: OpenAlex enrichment for top sources
                const topSources = lastMsg.sources.slice(0, 3)
                for (const src of topSources) {
                    if (src.title && src.title.length > 10) {
                        fetch(`/api/openalex/search?q=${encodeURIComponent(src.title)}&limit=1`)
                            .then(r => r.json())
                            .then(d => {
                                if (d.results?.[0]?.citationCount) {
                                    // Enrich source metadata silently
                                    src.score = Math.min(1, src.score + 0.05) // boost score for OpenAlex-verified sources
                                }
                            }).catch(() => { })
                    }
                }

                // §IMP-4: Auto-generate follow-up suggestions
                const userQ3 = messages.find(m => m.role === 'user' && m.timestamp && m.timestamp < (lastMsg.timestamp || Infinity))
                if (userQ3) {
                    fetch('/api/chat/followups', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ query: userQ3.content, response: lastMsg.content.slice(0, 500) }),
                    }).then(r => r.json()).then(d => {
                        if (d.followups?.length > 0) setFollowups(d.followups)
                    }).catch(() => { })
                }

                // §IMP-2: Debate detection across sources
                if (lastMsg.sources?.length > 1) {
                    fetch('/api/chat/debate', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ sources: lastMsg.sources }),
                    }).then(r => r.json()).then(d => {
                        if (d.has_debate) setDebateFlag({ msgId: streamMsgId, titles: d.disagreements.map((x: any) => x.title) })
                    }).catch(() => { })
                }

                // §CONTEXTUAL: Emit suggestions based on response content
                const suggestions: Suggestion[] = []
                const lowerContent = lastMsg.content.toLowerCase()
                // If response mentions methods → suggest Methods Lab
                const methodTerms = ['regression', 'instrumental variable', 'difference-in-difference', 'did', 'rct', 'iv', 'causal', 'identification', 'endogeneity']
                if (methodTerms.some(t => lowerContent.includes(t))) {
                    suggestions.push({ id: 'ctx-methods', icon: 'ML', label: 'Explore this method in Methods Lab', action: 'forensic', priority: 3 })
                }
                // If response cites papers → suggest Paper Dive
                if (lastMsg.sources && lastMsg.sources.length > 0) {
                    const topTitle = lastMsg.sources[0].title?.slice(0, 40) || 'this paper'
                    suggestions.push({ id: 'ctx-dive', icon: 'PD', label: `Deep dive into ${topTitle}`, action: 'atlas', priority: 2 })
                }
                // If causal claim detected → suggest Causal Lab
                if (['causal effect', 'treatment effect', 'counterfactual', 'randomiz'].some(t => lowerContent.includes(t))) {
                    suggestions.push({ id: 'ctx-causal', icon: 'CL', label: 'Test this claim in Causal Lab', action: 'causal', priority: 4 })
                }
                // If debate detected → suggest Socratic
                if (debateFlag) {
                    suggestions.push({ id: 'ctx-debate', icon: 'So', label: 'Run Socratic debate on this', action: 'socratic', priority: 5 })
                }
                // Always offer discover
                suggestions.push({ id: 'ctx-discover', icon: 'D', label: 'Find related papers on OpenAlex', action: 'search', priority: 1 })
                emitSuggestions(suggestions)
            }
        }
    }, [input, isLoading, messages, addMessage, updateMessage, setLoading, chatMode, sourcePolicy, selectedModel, answerLength, answerTemplate, verifyMode])  // §FIX F4: added missing deps

    // §NEW: Sidebar mini ask — defined after send to avoid reference-before-declaration
    const handleSidebarAsk = useCallback(() => {
        if (!sidebarInput.trim()) return
        setInput(sidebarInput.trim())
        setSidebarInput('')
        setTimeout(() => send(), 50)
    }, [sidebarInput, send])

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            send()
        }
    }

    // Click citation badge -> open source in Inspector
    const handleSourceClick = useCallback((source: Source, index: number, e: React.MouseEvent) => {
        if (e.metaKey || e.ctrlKey) {
            addPinnedSource(source)
        } else {
            setSelection({
                type: 'citation',
                id: source.sha256 || `source-${index}`,
                title: source.title,
                content: source.snippet,
                metadata: {
                    author: source.author,
                    year: source.year,
                    page: source.page,
                    section: source.section_heading,
                    score: source.score,
                    doc_type: source.doc_type,
                    academic_topic: source.academic_topic,
                    file_name: source.file_name,
                    rel_path: source.rel_path,
                    chunk: source.chunk,
                    bm25_score: source.bm25_score,
                    vector_score: source.vector_score,
                },
            })
        }
    }, [setSelection, addPinnedSource])

    const formatTime = (ts: number) => {
        const d = new Date(ts)
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }

    // Toggle evidence drawer for a message
    const toggleEvidence = (msgId: string) => {
        setExpandedEvidence(prev => ({ ...prev, [msgId]: !prev[msgId] }))
    }

    // Send feedback (up/down) to backend
    const sendFeedback = useCallback(async (msg: ChatMessage, rating: 'up' | 'down') => {
        if (feedback[msg.id]) return // Already rated
        setFeedback(prev => ({ ...prev, [msg.id]: rating }))
        if (rating === 'down') {
            setShowCorrection(prev => ({ ...prev, [msg.id]: true }))
        }
        const msgIndex = messages.findIndex(m => m.id === msg.id)
        const userMsg = messages.slice(0, msgIndex).reverse().find(m => m.role === 'user')
        try {
            await fetch('/api/feedback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    message_id: msg.id,
                    question: userMsg?.content || '',
                    answer: msg.content,
                    rating,
                }),
            })
        } catch { useEdithStore.getState().addToast('warning', 'Could not save feedback — backend offline') }
    }, [feedback, messages])

    // Submit correction for a thumbs-down message
    const submitCorrection = useCallback(async (msg: ChatMessage) => {
        const correction = correctionInput[msg.id]
        if (!correction || correction.trim().length < 20) return
        const msgIndex = messages.findIndex(m => m.id === msg.id)
        const userMsg = messages.slice(0, msgIndex).reverse().find(m => m.role === 'user')
        try {
            await fetch('/api/feedback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    message_id: msg.id,
                    question: userMsg?.content || '',
                    answer: msg.content,
                    rating: 'down',
                    correction: correction.trim(),
                }),
            })
            setShowCorrection(prev => ({ ...prev, [msg.id]: false }))
        } catch { useEdithStore.getState().addToast('warning', 'Could not save correction — backend offline') }  // §FIX F2: was silent
    }, [correctionInput, messages])

    // §1.6: Handle citation hover to show preview card
    const handleCitationHover = useCallback((source: Source, e: React.MouseEvent) => {
        if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current)
        const rect = (e.target as HTMLElement).getBoundingClientRect()
        setHoverSource({ source, x: rect.left, y: rect.bottom + 4 })
    }, [])

    const handleCitationLeave = useCallback(() => {
        hoverTimeoutRef.current = window.setTimeout(() => setHoverSource(null), 200)
    }, [])

    // §1.5: Copy response with citations
    const copyWithCitations = useCallback(async (msg: ChatMessage, format: 'apa' | 'latex') => {
        const text = formatCitationForClipboard(msg.content, msg.sources || [], format)
        try {
            await navigator.clipboard.writeText(text)
            setCopyFormat(prev => ({ ...prev, [msg.id]: format }))
            setTimeout(() => setCopyFormat(prev => ({ ...prev, [msg.id]: null })), 2000)
        } catch { useEdithStore.getState().addToast('warning', 'Could not copy — clipboard access denied') }
    }, [])

    // §1.7: Pin response to Notes
    const pinToNotes = useCallback(async (msg: ChatMessage) => {
        const noteSources = (msg.sources || []).map((s, i) =>
            `[S${i + 1}] ${s.author || 'Unknown'} (${s.year || 'n.d.'}). ${s.title}`
        ).join('\n')
        const noteContent = `${msg.content}\n\n---\nSources:\n${noteSources}`
        try {
            await fetch('/api/notes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: `Chat: ${msg.content.slice(0, 50)}...`,
                    content: noteContent,
                    tags: ['from-chat'],
                    status: 'draft',
                }),
            })
        } catch { useEdithStore.getState().addToast('warning', 'Could not pin to notes — backend offline') }
    }, [])

    // §1.10: Voice input using Web Speech API
    const toggleVoiceInput = useCallback(() => {
        if (isRecording) {
            recognitionRef.current?.stop()
            setIsRecording(false)
            return
        }
        // eslint-disable-next-line -- Web Speech API types not available in all envs
        const Win = window as unknown as Record<string, unknown>
        const SpeechRecognitionCtor = (Win.SpeechRecognition || Win.webkitSpeechRecognition) as { new(): Record<string, unknown> } | undefined
        if (!SpeechRecognitionCtor) return
        const recognition = new SpeechRecognitionCtor()
        recognition.continuous = true
        recognition.interimResults = true
        recognition.lang = 'en-US'
        recognition.onresult = (event: Record<string, unknown>) => {
            const results = event.results as { length: number;[i: number]: { [j: number]: { transcript: string } } }
            let transcript = ''
            for (let i = (event.resultIndex as number) || 0; i < results.length; i++) {
                transcript += results[i][0].transcript
            }
            setInput(prev => {
                const base = prev.replace(/\s*\[listening\.\.\.\]\s*$/, '')
                return base + transcript
            })
        }
        recognition.onerror = () => setIsRecording(false)
        recognition.onend = () => setIsRecording(false)
        recognitionRef.current = recognition as { stop: () => void }
            ; (recognition.start as () => void)()
        setIsRecording(true)
    }, [isRecording])

    // §1.4: Fork conversation at a message
    const forkAtMessage = useCallback((msgId: string) => {
        const msgIndex = messages.findIndex(m => m.id === msgId)
        if (msgIndex < 0) return
        const forkedHistory = messages.slice(0, msgIndex + 1)
        const branchId = `branch-${Date.now()}`
        setBranchPoints(prev => ({
            ...prev,
            [msgId]: [...(prev[msgId] || []), branchId],
        }))
        // Keep messages up to fork point - user can start new conversation thread from here
    }, [messages])

    // Render content with inline citation badges
    const renderContent = (content: string, sources?: Source[]) => {
        if (!sources || sources.length === 0) {
            return <Markdown remarkPlugins={remarkPluginSet} rehypePlugins={rehypePluginSet}>{content}</Markdown>
        }

        const parts: React.ReactNode[] = []
        const regex = /\[S(\d+)\]/g
        let lastIndex = 0
        let match

        while ((match = regex.exec(content)) !== null) {
            if (match.index > lastIndex) {
                const textBefore = content.slice(lastIndex, match.index)
                parts.push(
                    <Markdown key={`text-${lastIndex}`} remarkPlugins={remarkPluginSet} rehypePlugins={rehypePluginSet}>
                        {textBefore}
                    </Markdown>
                )
            }

            const sourceIdx = parseInt(match[1], 10) - 1
            const source = sources[sourceIdx]
            if (source) {
                parts.push(
                    <button
                        key={`cite-${match.index}`}
                        className={`citation-badge ${confidenceClass(source.score)}`}
                        onClick={(e) => handleSourceClick(source, sourceIdx, e)}
                        onMouseEnter={(e) => handleCitationHover(source, e)}
                        onMouseLeave={handleCitationLeave}
                        title={`${source.title}${source.author ? ` — ${source.author}` : ''}${source.year ? ` (${source.year})` : ''}\nScore: ${(source.score * 100).toFixed(0)}%\nCmd+click to pin`}
                    >
                        S{match[1]}
                    </button>
                )
            } else {
                parts.push(<span key={`cite-${match.index}`} className="citation-badge citation-badge--missing">S{match[1]}</span>)
            }

            lastIndex = match.index + match[0].length
        }

        if (lastIndex < content.length) {
            parts.push(
                <Markdown key={`text-${lastIndex}`} remarkPlugins={remarkPluginSet} rehypePlugins={rehypePluginSet}>
                    {content.slice(lastIndex)}
                </Markdown>
            )
        }

        return parts.length > 0 ? <>{parts}</> : <Markdown remarkPlugins={remarkPluginSet} rehypePlugins={rehypePluginSet}>{content}</Markdown>
    }

    // Policy badge label
    const policyLabel = (p?: string) => {
        switch (p) {
            case 'files_only': return 'Files'
            case 'web_only': return 'Web'
            case 'files_web': return 'Files + Web'
            default: return null
        }
    }

    // §1.9: Coverage breakdown - analyze which facts are sourced
    const renderCoverageBreakdown = (msg: ChatMessage) => {
        if (!showCoverageBreakdown[msg.id] || !msg.sources) return null
        const sentences = msg.content.split(/(?<=[.!?])\s+/)
        const citedSentences = sentences.filter(s => /\[S\d+\]/.test(s))
        const uncitedSentences = sentences.filter(s => !/\[S\d+\]/.test(s) && s.length > 20)

        return (
            <div className="coverage-breakdown">
                <div className="coverage-breakdown__header">
                    <span className="coverage-breakdown__title">Coverage Breakdown</span>
                    <button className="coverage-breakdown__close" onClick={() => setShowCoverageBreakdown(p => ({ ...p, [msg.id]: false }))}>×</button>
                </div>
                <div className="coverage-breakdown__stats">
                    <span className="coverage-breakdown__stat coverage-breakdown__stat--sourced">
                        {citedSentences.length} sourced claims
                    </span>
                    <span className="coverage-breakdown__stat coverage-breakdown__stat--unsourced">
                        ○ {uncitedSentences.length} unsourced claims
                    </span>
                </div>
                {uncitedSentences.length > 0 && (
                    <div className="coverage-breakdown__list">
                        <div className="coverage-breakdown__section-title">Unsourced statements:</div>
                        {uncitedSentences.slice(0, 5).map((s, i) => (
                            <div key={i} className="coverage-breakdown__item">{s.slice(0, 120)}{s.length > 120 ? '…' : ''}</div>
                        ))}
                    </div>
                )}
            </div>
        )
    }

    // §NEW: Render paragraph confidence bands
    const renderParaConfidence = (msg: ChatMessage) => {
        const paras = paraConfidence[msg.id]
        if (!paras || paras.length === 0) return null
        return (
            <div className="coverage-breakdown" style={{ marginTop: 8 }}>
                <div className="coverage-breakdown__header">
                    <span className="coverage-breakdown__title">Paragraph Confidence</span>
                </div>
                {paras.map((p, i) => (
                    <div key={i} style={{
                        borderLeft: `3px solid ${p.level === 'green' ? '#3fb950' : p.level === 'yellow' ? '#d29922' : '#f85149'}`,
                        padding: '4px 8px', margin: '4px 0', fontSize: '0.85em', opacity: 0.9,
                    }}>
                        {p.text?.slice(0, 120)}{(p.text?.length || 0) > 120 ? '…' : ''}
                    </div>
                ))}
            </div>
        )
    }

    // §NEW: Render contradiction + freshness warnings
    const renderWarnings = (msg: ChatMessage) => {
        const contras = contradictions[msg.id]
        const stale = staleWarnings[msg.id]
        if ((!contras || contras.length === 0) && (!stale || stale.length === 0)) return null
        return (
            <div className="coverage-breakdown" style={{ marginTop: 8, borderColor: '#d29922' }}>
                {contras && contras.length > 0 && (
                    <div style={{ padding: '4px 8px' }}>
                        <strong style={{ color: '#d29922' }}> Source Contradictions:</strong>
                        {contras.map((c, i) => <div key={i} style={{ fontSize: '0.85em', opacity: 0.8, marginTop: 2 }}>{c.description || JSON.stringify(c)}</div>)}
                    </div>
                )}
                {stale && stale.length > 0 && (
                    <div style={{ padding: '4px 8px' }}>
                        <strong style={{ color: '#f85149' }}>Stale Sources:</strong>
                        {stale.map((s, i) => <div key={i} style={{ fontSize: '0.85em', opacity: 0.8, marginTop: 2 }}>S{(s.source_idx || 0) + 1}: {s.warning || `Year ${s.year}`}</div>)}
                    </div>
                )}
            </div>
        )
    }

    // ---- Evidence Drawer ---- //
    const renderEvidenceDrawer = (msg: ChatMessage) => {
        if (!msg.sources || msg.sources.length === 0) return null
        const isOpen = expandedEvidence[msg.id] || false
        return (
            <div className="evidence-drawer">
                <button
                    className="evidence-drawer__toggle"
                    onClick={() => toggleEvidence(msg.id)}
                >
                    <span className={`evidence-drawer__chevron ${isOpen ? 'evidence-drawer__chevron--open' : ''}`}>▶</span>
                    <span>{msg.sources.length} sources</span>
                    {msg.citationCoverage !== undefined && (
                        <button
                            className={`evidence-drawer__coverage ${coverageClass(msg.citationCoverage)}`}
                            onClick={(e) => { e.stopPropagation(); setShowCoverageBreakdown(p => ({ ...p, [msg.id]: !p[msg.id] })) }}
                            title="Click for coverage breakdown"
                        >
                            {Math.round(msg.citationCoverage * 100)}% cited
                        </button>
                    )}
                </button>
                {isOpen && (
                    <div className="evidence-drawer__list">
                        {msg.sources.map((s, i) => {
                            // Source confidence coloring: green >0.7, yellow 0.4-0.7, red <0.4
                            const score = s.score ?? 0
                            const chipColor = score > 0.7 ? 'var(--text-primary)' : score > 0.4 ? 'var(--text-secondary)' : 'var(--text-tertiary)'
                            return (
                                <button
                                    key={`${s.sha256}-${s.chunk}-${i}`}
                                    className="evidence-drawer__item"
                                    onClick={(e) => handleSourceClick(s, i, e)}
                                    title={`Score: ${(s.score * 100).toFixed(0)}% — Cmd+click to pin`}
                                >
                                    <span className={`evidence-drawer__idx ${confidenceClass(s.score)}`}>S{i + 1}</span>
                                    <span className="evidence-drawer__title">{(s.title || 'Source').slice(0, 50)}</span>
                                    {s.author && <span className="evidence-drawer__meta">{s.author.slice(0, 20)}</span>}
                                    {s.year && <span className="evidence-drawer__meta">{s.year}</span>}
                                    <span className="evidence-drawer__score" style={{ color: chipColor }}>{(s.score * 100).toFixed(0)}%</span>
                                </button>
                            )
                        })}
                    </div>
                )}
            </div>
        )
    }

    // ---- Recovery Card ---- //
    const renderRecoveryCard = (msg: ChatMessage) => {
        if (!msg.noEvidence || !msg.recoverySuggestions) return null
        return (
            <div className="recovery-card">
                <div className="recovery-card__header">Not found in sources</div>
                <div className="recovery-card__body">
                    {msg.recoverySuggestions.message}
                </div>
                {msg.recoverySuggestions.keywords.length > 0 && (
                    <div className="recovery-card__keywords">
                        {msg.recoverySuggestions.keywords.map((kw, i) => (
                            <button key={i} className="recovery-card__keyword" onClick={() => { setInput(kw); inputRef.current?.focus() }}>
                                {kw}
                            </button>
                        ))}
                    </div>
                )}
            </div>
        )
    }

    // §1.3: Render follow-up suggestions
    const renderFollowUps = (msg: ChatMessage) => {
        if (msg.role !== 'assistant' || !msg.content || msg.content.startsWith('Error:')) return null
        const followUps = generateFollowUps(msg.content, msg.sources)
        if (followUps.length === 0) return null
        // Only show on the last assistant message
        const lastAssistant = [...messages].reverse().find(m => m.role === 'assistant')
        if (lastAssistant?.id !== msg.id) return null

        return (
            <div className="follow-ups">
                <div className="follow-ups__label">Follow up:</div>
                <div className="follow-ups__buttons">
                    {followUps.map((q, i) => (
                        <button key={i} className="follow-ups__btn" onClick={() => { setInput(q); inputRef.current?.focus() }}>
                            {q}
                        </button>
                    ))}
                </div>
            </div>
        )
    }

    // §1.8: Render message action buttons (copy, pin, fork, compare)
    const renderMessageActions = (msg: ChatMessage) => {
        if (msg.role !== 'assistant') return null
        return (
            <div className="chat-msg__actions">
                {/* §1.5: Copy with citation */}
                <div className="chat-msg__action-group">
                    <button
                        className="chat-msg__action-btn"
                        onClick={() => copyWithCitations(msg, 'apa')}
                        title="Copy with APA citations"
                    >
                        {copyFormat[msg.id] === 'apa' ? 'Copied' : 'APA'}
                    </button>
                    <button
                        className="chat-msg__action-btn"
                        onClick={() => copyWithCitations(msg, 'latex')}
                        title="Copy with LaTeX citations"
                    >
                        {copyFormat[msg.id] === 'latex' ? 'Copied' : 'LaTeX'}
                    </button>
                </div>
                {/* §1.7: Pin to Notes */}
                <button
                    className="chat-msg__action-btn"
                    onClick={() => pinToNotes(msg)}
                    title="Save as draft note"
                >
                    Note
                </button>
                {/* §1.4: Fork/Branch */}
                <button
                    className="chat-msg__action-btn"
                    onClick={() => forkAtMessage(msg.id)}
                    title="Fork conversation from here"
                >
                    Fork
                </button>
                {branchPoints[msg.id] && (
                    <span className="chat-msg__branch-count">{branchPoints[msg.id].length} branch{branchPoints[msg.id].length > 1 ? 'es' : ''}</span>
                )}
                {/* §4.0: Pin as knowledge card */}
                <button
                    className={`chat-msg__action-btn pin-answer-btn ${msg.pinned ? 'pin-answer-btn--pinned' : ''}`}
                    onClick={() => pinToNotes(msg)}
                    title="Pin as knowledge card"
                    aria-label={msg.pinned ? 'Unpin answer' : 'Pin answer'}
                >
                    {msg.pinned ? 'Pinned' : 'Pin'}
                </button>
                {/* Regenerate */}
                <button
                    className="chat-msg__action-btn chat-msg__action-btn--regen"
                    onClick={() => {
                        // Find the user message that preceded this one
                        const idx = messages.findIndex(m => m.id === msg.id)
                        if (idx > 0 && messages[idx - 1].role === 'user') {
                            setInput(messages[idx - 1].content)
                            setTimeout(() => send(), 50)
                        }
                    }}
                    title="Regenerate with current settings"
                >
                    Regen
                </button>
                {/* Export this message */}
                <div style={{ position: 'relative', display: 'inline-block' }}>
                    <button
                        className="chat-msg__action-btn"
                        onClick={() => setShowExportMenu(showExportMenu === msg.id ? null : msg.id)}
                        title="Export"
                    >
                        Export ▾
                    </button>
                    {showExportMenu === msg.id && (
                        <div className="chat-export-menu">
                            <button onClick={() => { handleWordExport(); setShowExportMenu(null) }}>.docx</button>
                            <button onClick={() => { handleLatexExport(); setShowExportMenu(null) }}>.tex</button>
                            <button onClick={() => { handleNotionExport(); setShowExportMenu(null) }}>Notion</button>
                            <button onClick={async () => {
                                try {
                                    const resp = await fetch('/api/export/ris', {
                                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ content: msg.content, title: 'Edith Export' }),
                                    })
                                    const d = await resp.json()
                                    if (d.ris) { navigator.clipboard.writeText(d.ris); useEdithStore.getState().addToast('success', 'RIS copied to clipboard') }
                                } catch { useEdithStore.getState().addToast('error', 'RIS export unavailable') }
                                setShowExportMenu(null)
                            }}>.ris</button>
                            <button onClick={async () => {
                                try {
                                    const resp = await fetch('/api/export/refworks', {
                                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ content: msg.content, title: 'Edith Export' }),
                                    })
                                    const d = await resp.json()
                                    if (d.refworks) { navigator.clipboard.writeText(d.refworks); useEdithStore.getState().addToast('success', 'RefWorks copied to clipboard') }
                                } catch { useEdithStore.getState().addToast('error', 'RefWorks export unavailable') }
                                setShowExportMenu(null)
                            }}>RefWorks</button>
                        </div>
                    )}
                </div>
            </div>
        )
    }

    // Show welcome if no messages
    if (messages.length === 0 && !isLoading) {
        return (
            <div className="chat-panel" style={chatZoomStyle}>
                <div className="welcome">
                    <div className="welcome__logo">Edith</div>
                    <div className="welcome__subtitle">
                        Your research intelligence assistant. Ask me about political science,
                        your readings, or any topic in your corpus.
                    </div>
                    <div className="welcome__shortcuts">
                        {welcomeCards.map((card, i) => (
                            <button key={i} className="welcome__shortcut" onClick={() => { setInput(card.query); inputRef.current?.focus() }}>
                                <div className="welcome__shortcut-icon">{card.icon}</div>
                                <div className="welcome__shortcut-label">{card.label}</div>
                                <div className="welcome__shortcut-desc">{card.desc}</div>
                            </button>
                        ))}
                    </div>
                    {/* §AGENTIC: Proactive suggestions from Winnie */}
                    {proactiveSuggestions.length > 0 && (
                        <div className="welcome__suggestions">
                            <div className="welcome__suggestions-label">Winnie suggests</div>
                            {proactiveSuggestions.map((s, i) => (
                                <button key={i} className="welcome__suggestion-chip" onClick={() => { setInput(s); inputRef.current?.focus() }}>
                                    {s}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <div className="chat-input-area">
                    <div className="chat-input-container">
                        {/* §1.10: Voice input button */}
                        <button
                            className={`chat-voice-btn ${isRecording ? 'chat-voice-btn--recording' : ''}`}
                            onClick={toggleVoiceInput}
                            title={isRecording ? 'Stop recording' : 'Voice input'}
                        >
                            {isRecording ? 'Stop' : 'Mic'}
                        </button>
                        <textarea
                            ref={inputRef}
                            className="chat-input"
                            value={input}
                            onChange={handleInputChange}
                            onKeyDown={handleKeyDown}
                            placeholder="Ask Edith anything…"
                            rows={1}
                        />
                        <button
                            className="chat-send-btn"
                            onClick={send}
                            disabled={!input.trim()}
                            title="Send (Enter)"
                        >
                            <svg className="chat-send-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <line x1="12" y1="19" x2="12" y2="5" /><polyline points="5 12 12 5 19 12" />
                            </svg>
                        </button>
                    </div>
                    <div className="chat-hint">
                        Enter to send — Shift+Enter for new line — Cmd+click citation to pin
                        <span className="chat-hint__zoom">
                            Zoom:
                            <button className="chat-hint__zoom-btn" onClick={zoomChatOut} title="Zoom out">−</button>
                            <button className="chat-hint__zoom-btn" onClick={resetChatZoom} title="Reset zoom">{chatZoomPercent}%</button>
                            <button className="chat-hint__zoom-btn" onClick={zoomChatIn} title="Zoom in">+</button>
                        </span>
                        {messages.some(m => m.role === 'assistant') && (
                            <button className="chat-hint__export" onClick={handleWordExport} title="Export to Word">
                                Export .docx
                            </button>
                        )}
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="chat-canvas-layout" style={{ position: 'relative' }} onWheelCapture={handleCanvasWheel}>
            {/* ── Left: Memory Sidebar ── */}
            <aside className="memory-sidebar">
                <div>
                    <div className="section-header">Memory Tiers</div>
                    <button className="memory-tier">
                        <span className="memory-tier__icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" /></svg></span> Archival
                    </button>
                    <button className="memory-tier">
                        <span className="memory-tier__icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg></span> Curated
                    </button>
                    <button className="memory-tier memory-tier--active">
                        <span className="memory-tier__icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg></span> Session
                    </button>
                </div>
                <div>
                    <div className="section-header">Workspaces</div>
                    <button className="workspace-item">
                        <span className="memory-tier__icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="20" height="14" rx="2" /><line x1="8" y1="21" x2="16" y2="21" /><line x1="12" y1="17" x2="12" y2="21" /></svg></span>
                        <span>Sub-nationalism</span>
                    </button>
                    <button className="workspace-item">
                        <span className="memory-tier__icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="20" height="14" rx="2" /><line x1="8" y1="21" x2="16" y2="21" /><line x1="12" y1="17" x2="12" y2="21" /></svg></span>
                        <span>Digital Governance</span>
                    </button>
                </div>
                <div className="hardware-footer">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="2" width="20" height="8" rx="2" /><rect x="2" y="14" width="20" height="8" rx="2" /><circle cx="6" cy="6" r="1" /><circle cx="6" cy="18" r="1" /></svg>
                    <div>
                        <div className="hardware-footer__name">Hardware Linked</div>
                        <div className="hardware-footer__status">Vault Sync Active</div>
                    </div>
                </div>
            </aside>

            {/* ── Center: Chat Canvas ── */}
            <div className="chat-panel" style={{ flex: 1, ...chatZoomStyle }}>
                <div
                    ref={messagesViewportRef}
                    className="chat-messages"
                    onScroll={handleMessagesScroll}
                    onMouseUp={(e) => {
                        const sel = window.getSelection()
                        const text = sel?.toString().trim()
                        if (text && text.length > 3) {
                            setLassoPos({ x: e.clientX, y: e.clientY - 50, text })
                        } else {
                            setLassoPos(null)
                        }
                    }}
                >
                    {messages.map((msg) => (
                        <div key={msg.id} className={`chat-msg chat-msg--${msg.role} ${msg.noEvidence ? 'chat-msg--no-evidence' : ''}`}>
                            <div className="chat-msg__header">
                                <div className={`chat-msg__avatar chat-msg__avatar--${msg.role}`}>
                                    {msg.role === 'user' ? 'U' : ''}
                                </div>
                                <div className="chat-msg__name">
                                    {msg.role === 'user' ? 'You' : 'Edith'}
                                </div>
                            </div>
                            <div className="chat-msg__body">
                                {msg.role === 'assistant'
                                    ? renderContent(msg.content, msg.sources)
                                    : <Markdown remarkPlugins={remarkPluginSet} rehypePlugins={rehypePluginSet}>{msg.content}</Markdown>
                                }
                            </div>

                            {/* Recovery card for "not found" */}
                            {msg.role === 'assistant' && renderRecoveryCard(msg)}

                            {/* Evidence drawer replaces old source chips */}
                            {msg.role === 'assistant' && renderEvidenceDrawer(msg)}

                            {/* §1.9: Coverage breakdown */}
                            {msg.role === 'assistant' && renderCoverageBreakdown(msg)}
                            {msg.role === 'assistant' && renderParaConfidence(msg)}
                            {msg.role === 'assistant' && renderWarnings(msg)}

                            {/* §1.8: Message action buttons */}
                            {msg.role === 'assistant' && renderMessageActions(msg)}

                            {/* Explainability footer with feedback */}
                            {msg.role === 'assistant' && msg.usedModel && (
                                <div className="chat-msg__explain">
                                    <span className="explain-tag">{msg.usedModel}</span>
                                    {msg.sourceCount !== undefined && msg.sourceCount > 0 && (
                                        <span className="explain-tag">{msg.sourceCount} sources</span>
                                    )}
                                    {msg.auditStatus && (
                                        <span className={`explain-tag`} style={{
                                            color: msg.auditStatus === 'clean' ? '#16a34a' :
                                                msg.auditStatus === 'failed' ? '#dc2626' : '#d97706'
                                        }} title={
                                            msg.auditStatus === 'clean' ? 'Citations verified by audit' :
                                                msg.auditStatus === 'failed' ? 'Audit found citation issues' :
                                                    'Answer not audited'
                                        }>
                                            {msg.auditStatus === 'clean' ? ' Verified' :
                                                msg.auditStatus === 'failed' ? ' Audit failed' : ' Not verified'}
                                        </span>
                                    )}
                                    {msg.citationCoverage !== undefined && (
                                        <span className={`explain-tag ${coverageClass(msg.citationCoverage)}`}>
                                            {Math.round(msg.citationCoverage * 100)}% coverage
                                        </span>
                                    )}
                                    {/* §AUTOPILOT: Confidence badge */}
                                    {msg.confidence && (
                                        <span className="explain-tag" style={{
                                            color: msg.confidence.level === 'high' ? '#16a34a' :
                                                msg.confidence.level === 'medium' ? '#d97706' : '#dc2626',
                                            fontWeight: 600,
                                        }} title={`Confidence: ${Math.round(msg.confidence.confidence * 100)}% — ${msg.confidence.sources_cited}/${msg.confidence.sources_used} sources cited`}>
                                            {msg.confidence.level === 'high' ? '•' : msg.confidence.level === 'medium' ? '◦' : '•'}
                                            {' '}{Math.round(msg.confidence.confidence * 100)}% confident
                                        </span>
                                    )}
                                    <span className="explain-tag--spacer" />
                                    <button
                                        className={`feedback-btn ${feedback[msg.id] === 'up' ? 'feedback-btn--active-up' : ''}`}
                                        onClick={() => sendFeedback(msg, 'up')}
                                        disabled={!!feedback[msg.id]}
                                        title="Good answer — save as training data"
                                    >+1</button>
                                    <button
                                        className={`feedback-btn ${feedback[msg.id] === 'down' ? 'feedback-btn--active-down' : ''}`}
                                        onClick={() => sendFeedback(msg, 'down')}
                                        disabled={!!feedback[msg.id]}
                                        title="Bad answer — flag for review"
                                    >-1</button>
                                </div>
                            )}

                            {/* Correction input for thumbs-down */}
                            {showCorrection[msg.id] && (
                                <div className="correction-input">
                                    <textarea
                                        className="correction-input__field"
                                        placeholder="What should the correct answer be? (optional, 20+ chars)"
                                        value={correctionInput[msg.id] || ''}
                                        onChange={(e) => setCorrectionInput(prev => ({ ...prev, [msg.id]: e.target.value }))}
                                        rows={3}
                                    />
                                    <button
                                        className="correction-input__submit"
                                        onClick={() => submitCorrection(msg)}
                                        disabled={!correctionInput[msg.id] || correctionInput[msg.id].trim().length < 20}
                                    >Submit Correction</button>
                                </div>
                            )}

                            {/* §1.3: Follow-up suggestions */}
                            {renderFollowUps(msg)}
                        </div>
                    ))}

                    {/* Logic-Trace: Streaming self-correction panel */}
                    {isLoading && (
                        <div className="logic-trace">
                            <div className="logic-trace__header">
                                <div className="logic-trace__avatar">E</div>
                                <div className="logic-trace__title">Edith is thinking…</div>
                                <div className={`logic-trace__stage logic-trace__stage--${streamingStage}`}>
                                    {streamingStage === 'routing' && 'Routing query…'}
                                    {streamingStage === 'retrieving' && 'Searching vault…'}
                                    {streamingStage === 'grounding' && 'Grounding in sources…'}
                                    {streamingStage === 'synthesizing' && 'Synthesizing answer…'}
                                    {streamingStage === 'correcting' && 'Self-correcting…'}
                                    {streamingStage === 'idle' && 'Initializing…'}
                                </div>
                            </div>
                            <div className="logic-trace__skeleton">
                                <div className="logic-trace__skeleton-line" style={{ width: '80%' }} />
                                <div className="logic-trace__skeleton-line" style={{ width: '60%' }} />
                                <div className="logic-trace__skeleton-line" style={{ width: '70%' }} />
                            </div>
                            {stageLog.length > 0 && (
                                <div className="logic-trace__log">
                                    {stageLog.map((entry, i) => (
                                        <div key={i} className="logic-trace__entry">
                                            <span className="logic-trace__dot" />
                                            <span>{entry}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                            <button className="logic-trace__stop" onClick={stopGeneration}>Stop</button>
                        </div>
                    )}

                    {/* §IMP-4: Follow-up suggestion chips */}
                    {followups.length > 0 && !isLoading && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '8px 12px' }}>
                            {followups.map((q, i) => (
                                <button key={i} onClick={() => { setInput(q); setFollowups([]); inputRef.current?.focus() }}
                                    style={{ fontSize: 11, padding: '6px 12px', border: '1px solid rgba(56,189,248,0.2)', borderRadius: 16, background: 'rgba(56,189,248,0.06)', color: '#7dd3fc', cursor: 'pointer', transition: 'all 0.15s', maxWidth: '100%', textAlign: 'left' }}>
                                    → {q}
                                </button>
                            ))}
                        </div>
                    )}

                    {/* §IMP-2: Debate detection banner */}
                    {debateFlag && (
                        <div style={{ margin: '4px 12px 8px', padding: '8px 12px', borderRadius: 8, background: 'rgba(251,146,60,0.1)', border: '1px solid rgba(251,146,60,0.3)', display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 16 }}></span>
                            <div>
                                <div style={{ fontSize: 12, fontWeight: 600, color: '#fb923c' }}>Sources may disagree</div>
                                <div style={{ fontSize: 11, color: '#94a3b8' }}>{debateFlag.titles.join(', ')}</div>
                            </div>
                            <button onClick={() => setDebateFlag(null)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>×</button>
                        </div>
                    )}

                    <div ref={messagesEndRef} />

                    {/* §IMP-46: Keyboard shortcuts overlay */}
                    {showShortcuts && (
                        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setShowShortcuts(false)}>
                            <div style={{ background: 'var(--bg-primary, #0f172a)', border: '1px solid rgba(56,189,248,0.2)', borderRadius: 16, padding: 24, maxWidth: 420, width: '90%' }} onClick={e => e.stopPropagation()}>
                                <h3 style={{ margin: '0 0 16px', fontSize: 16, color: '#e2e8f0' }}>Keyboard Shortcuts</h3>
                                {[
                                    ['⌘K', 'Command Palette — launch any mission'],
                                    ['?', 'Toggle this shortcuts panel'],
                                    ['Enter', 'Send message'],
                                    ['Shift+Enter', 'New line in message'],
                                    ['Esc', 'Close panels/modals'],
                                    ['⌘/', 'Toggle chat sidebar'],
                                    ['↑ / ↓', 'Navigate Library papers'],
                                    ['⌘B', 'Toggle Library panel'],
                                    ['⌘E', 'Export current context'],
                                    ['⌘.', 'Stop generation'],
                                ].map(([key, desc]) => (
                                    <div key={key} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid rgba(56,189,248,0.05)' }}>
                                        <kbd style={{ fontSize: 11, padding: '2px 6px', borderRadius: 4, background: 'rgba(56,189,248,0.1)', color: '#7dd3fc', fontFamily: 'monospace' }}>{key}</kbd>
                                        <span style={{ fontSize: 12, color: '#94a3b8' }}>{desc}</span>
                                    </div>
                                ))}
                                <div style={{ marginTop: 12, textAlign: 'center', fontSize: 11, color: '#64748b' }}>Press ? or click outside to close</div>
                            </div>
                        </div>
                    )}

                    {/* Intelligent Lasso: floating menu on text selection */}
                    {lassoPos && (
                        <div className="lasso-menu" style={{ position: 'fixed', left: lassoPos.x, top: lassoPos.y, zIndex: 9999 }}
                            onMouseDown={e => e.stopPropagation()}>
                            <button onClick={() => {
                                setInput(`Find sources that support: "${lassoPos.text}"`)
                                inputRef.current?.focus()
                                setLassoPos(null)
                            }}>Cite from Vault</button>
                            <button onClick={() => {
                                setInput(`Check the logical validity of this claim: "${lassoPos.text}"`)
                                inputRef.current?.focus()
                                setLassoPos(null)
                            }}>Check Logic</button>
                            <button onClick={() => setLassoPos(null)}>×</button>
                        </div>
                    )}
                </div>

                {/* §1.6: Floating source preview card */}
                {hoverSource && (
                    <div
                        className="source-preview-card"
                        style={{ left: hoverSource.x, top: hoverSource.y }}
                        onMouseEnter={() => { if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current) }}
                        onMouseLeave={handleCitationLeave}
                    >
                        <div className="source-preview-card__title">{hoverSource.source.title}</div>
                        {hoverSource.source.author && <div className="source-preview-card__meta">{hoverSource.source.author}{hoverSource.source.year ? `, ${hoverSource.source.year}` : ''}</div>}
                        <div className="source-preview-card__snippet">{(hoverSource.source.snippet || '').slice(0, 200)}</div>
                        <div className="source-preview-card__score">
                            Relevance: <span className={confidenceClass(hoverSource.source.score)}>{(hoverSource.source.score * 100).toFixed(0)}%</span>
                        </div>
                    </div>
                )}

                <div className="chat-input-area">
                    {/* §4.0: Answer controls bar */}
                    <div className="answer-controls" role="toolbar" aria-label="Answer controls">
                        <span className="answer-controls__label">Length</span>
                        <div className="answer-controls__group" role="radiogroup" aria-label="Answer length">
                            {(['brief', 'standard', 'exhaustive'] as const).map(len => (
                                <button
                                    key={len}
                                    className={`answer-controls__btn ${answerLength === len ? 'answer-controls__btn--active' : ''}`}
                                    onClick={() => setAnswerLength(len)}
                                    role="radio"
                                    aria-checked={answerLength === len}
                                    aria-label={`${len} answer length`}
                                >
                                    {len.charAt(0).toUpperCase() + len.slice(1)}
                                </button>
                            ))}
                        </div>
                        <span className="answer-controls__label">Template</span>
                        <select
                            className="answer-controls__select"
                            value={answerTemplate}
                            onChange={e => setAnswerTemplate(e.target.value)}
                            aria-label="Answer template"
                        >
                            <option value="default">Default</option>
                            <option value="memo">Policy Memo</option>
                            <option value="executive_summary">Executive Summary</option>
                            <option value="blog">Blog Post</option>
                            <option value="pre_registration">Pre-Registration</option>
                            <option value="lit_review">Literature Review</option>
                            <option value="research_design">Research Design</option>
                            <option value="counterargument">Counterargument</option>
                            <option value="exam">Exam Questions</option>
                        </select>
                    </div>
                    <div className="chat-input-container">
                        {/* §1.10: Voice input */}
                        <button
                            className={`chat-voice-btn ${isRecording ? 'chat-voice-btn--recording' : ''}`}
                            onClick={toggleVoiceInput}
                            title={isRecording ? 'Stop recording' : 'Voice input'}
                        >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" /></svg>
                        </button>
                        <button className="chat-attach-btn" title="Attach file">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>
                        </button>
                        <textarea
                            ref={inputRef}
                            className="chat-input"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Ask Edith anything..."
                            rows={1}
                        />
                        <button
                            className={`chat-send-btn ${isLoading ? 'chat-stop-btn' : ''}`}
                            onClick={isLoading ? stopGeneration : send}
                            disabled={!isLoading && !input.trim()}
                            title={isLoading ? "Stop generating" : "Send (Enter)"}
                        >
                            {isLoading ? (
                                <div className="stop-icon" />
                            ) : (
                                <svg className="chat-send-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <line x1="12" y1="19" x2="12" y2="5" /><polyline points="5 12 12 5 19 12" />
                                </svg>
                            )}
                        </button>
                    </div>
                    <div className="chat-hint">
                        Enter to send — Shift+Enter for new line — Cmd+click citation to pin
                        <span className="chat-hint__zoom">
                            Zoom:
                            <button className="chat-hint__zoom-btn" onClick={zoomChatOut} title="Zoom out">−</button>
                            <button className="chat-hint__zoom-btn" onClick={resetChatZoom} title="Reset zoom">{chatZoomPercent}%</button>
                            <button className="chat-hint__zoom-btn" onClick={zoomChatIn} title="Zoom in">+</button>
                        </span>
                    </div>
                </div>
            </div>

            {/* ── Right: Logic Trace Panel ── */}
            <aside className="logic-panel">
                {/* Logic-Trace Engine Header */}
                <div className="logic-panel__header">
                    <span className="logic-panel__title">Logic-Trace Engine</span>
                    <span className="logic-panel__live-badge">Live</span>
                </div>
                <div className="logic-panel__progress-bar">
                    <div className={`logic-panel__progress-fill logic-panel__progress-fill--${isLoading ? 'active' : 'idle'}`} />
                </div>

                {/* Winnie Agent Card */}
                <div className="winnie-card">
                    <div className="winnie-card__header">
                        <div className="winnie-card__avatar">W</div>
                        <div>
                            <div className="winnie-card__name">Winnie Agent</div>
                            <div className={`winnie-card__status ${isLoading ? 'winnie-card__status--thinking' : ''}`}>
                                {isLoading ? 'Thinking...' : 'Ready'}
                            </div>
                        </div>
                    </div>
                    {isLoading && (
                        <div className="winnie-card__activities">
                            {logicTraceEvents.length > 0 ? logicTraceEvents.slice(-2).map((ev, i) => (
                                <div key={i} className="winnie-card__activity">{ev.detail || ev.stage}...</div>
                            )) : (
                                <>
                                    <div className="winnie-card__activity">Scanning local sectors...</div>
                                    <div className="winnie-card__activity">Verifying citations...</div>
                                </>
                            )}
                        </div>
                    )}
                </div>

                {/* Indexed Sources */}
                <div className="grounding-section">
                    <div className="grounding-section__header">
                        <div className="section-header" style={{ marginBottom: 0 }}>Indexed Sources</div>
                        <span className="grounding-section__count">
                            {indexStats ? `${indexStats.chunks} chunks · ${indexStats.docs} docs` : `${messages.filter(m => m.sources?.length).reduce((a, m) => a + (m.sources?.length || 0), 0)} Active`}
                        </span>
                    </div>
                    {messages.slice(-3).filter(m => m.sources?.length).flatMap(m => m.sources!.slice(0, 2)).slice(0, 3).map((s, i) => (
                        <div key={i} className="grounding-pebble">
                            <div className="grounding-pebble__icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg></div>
                            <div>
                                <div className="grounding-pebble__title">{(s.title || 'Source').slice(0, 35)}</div>
                                <div className="grounding-pebble__meta">
                                    <span className="grounding-pebble__status">Indexed &amp; Analyzed</span>
                                    {staleWarnings[messages[messages.length - 1]?.id]?.some((sw: { title: string }) => sw.title === s.title) && (
                                        <span style={{ color: '#f59e0b', fontSize: 10, marginLeft: 4 }}> Stale</span>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Logic Trace Timeline */}
                <div>
                    <div className="section-header">Logic Trace</div>
                    <div className="logic-trace">
                        <div className="logic-trace__step">
                            <div className={`logic-trace__dot ${isLoading && streamingStage !== 'idle' ? 'logic-trace__dot--done' : isLoading ? 'logic-trace__dot--active' : 'logic-trace__dot--pending'}`} />
                            <div className="logic-trace__content">
                                <div className="logic-trace__title">Rewriting Query</div>
                                <div className="logic-trace__desc">Standardizing input for academic alignment.</div>
                            </div>
                        </div>
                        <div className="logic-trace__step">
                            <div className={`logic-trace__dot ${streamingStage === 'retrieving' ? 'logic-trace__dot--active' : ['grounding', 'synthesizing', 'correcting'].includes(streamingStage) ? 'logic-trace__dot--done' : 'logic-trace__dot--pending'}`} />
                            <div className="logic-trace__content">
                                <div className="logic-trace__title">Scanning Local Vault</div>
                                <div className="logic-trace__desc">Cross-referencing archival tier.</div>
                            </div>
                        </div>
                        <div className="logic-trace__step">
                            <div className={`logic-trace__dot ${['grounding', 'synthesizing'].includes(streamingStage) ? 'logic-trace__dot--active' : streamingStage === 'correcting' ? 'logic-trace__dot--done' : 'logic-trace__dot--pending'}`} />
                            <div className="logic-trace__content">
                                <div className="logic-trace__title">Winnie vs. Gemini Debate</div>
                                <div className="logic-trace__desc">Synthesizing adversarial viewpoints...</div>
                            </div>
                        </div>
                        <div className="logic-trace__step">
                            <div className={`logic-trace__dot ${streamingStage === 'correcting' ? 'logic-trace__dot--active' : 'logic-trace__dot--pending'}`} />
                            <div className="logic-trace__content">
                                <div className="logic-trace__title">Verified</div>
                                <div className="logic-trace__desc">Awaiting final synthesis consensus.</div>
                            </div>
                        </div>
                    </div>
                </div>

                <button className="view-graph-btn" onClick={() => setActiveTab('atlas')}>View Full Argument Graph</button>

                {/* Research Tools */}
                <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <button className="view-graph-btn" onClick={generateLitReview} disabled={generating === 'litreview'} style={{ fontSize: 11 }}>
                        {generating === 'litreview' ? 'Generating...' : ' Generate Literature Review'}
                    </button>
                    <button className="view-graph-btn" onClick={generateDesign} disabled={generating === 'design'} style={{ fontSize: 11 }}>
                        {generating === 'design' ? 'Generating...' : ' Generate Research Design'}
                    </button>
                </div>
                {generatedContent && (
                    <div style={{ margin: '8px 16px', padding: 10, background: 'var(--bg-secondary)', borderRadius: 8, fontSize: 11, maxHeight: 200, overflow: 'auto', border: '1px solid var(--border-primary)' }}>
                        <div style={{ fontWeight: 700, marginBottom: 4, display: 'flex', justifyContent: 'space-between' }}>
                            <span>Generated</span>
                            <button onClick={() => setGeneratedContent(null)} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}>×</button>
                        </div>
                        {generatedContent.slice(0, 1000)}
                    </div>
                )}

                <div className="logic-panel__mini-input">
                    <input
                        placeholder="Ask Winnie about current draft..."
                        value={sidebarInput}
                        onChange={e => setSidebarInput(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') handleSidebarAsk() }}
                    />
                    <button className="canvas-send-btn" style={{ width: 28, height: 28, fontSize: 14 }} onClick={handleSidebarAsk}>→</button>
                </div>
            </aside>

            {/* ── Bottom Status Bar ── */}
            <div className="edith-status-bar" style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}>
                <div className="edith-status-bar__left">
                    <span className="edith-status-bar__item edith-status-bar__item--ok">Systems Operational</span>
                    <span className="edith-status-bar__item">{indexStats ? `${indexStats.chunks} chunks indexed` : 'Connecting...'}</span>
                    <span className="edith-status-bar__item">Encryption: AES-256</span>
                </div>
                <div className="edith-status-bar__right">
                    <span>V1.0.4-Stable</span>
                    <span>{messages.length} messages</span>
                </div>
            </div>
        </div>
    )
}
