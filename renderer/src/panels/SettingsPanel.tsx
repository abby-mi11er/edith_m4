import React, { useState, useEffect, useCallback } from 'react'
import { useEdithStore } from '../store'

interface ModelOption {
    value: string
    label: string
    desc: string
}

const FALLBACK_MODELS: ModelOption[] = [
    { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', desc: 'Fast, general-purpose' },
    { value: 'ft:gpt-4o-mini-2024-07-18:personal:winnie-v1:D9xqwC8p', label: 'Winnie (Fine-tuned)', desc: 'Political science specialist' },
]

// ── ConnectorKeyRow: expandable key input for each connector ──
function ConnectorKeyRow({ connector, disabled, onSave }: {
    connector: { key: string; label: string; desc: string; category: string; envKey: string; placeholder: string }
    disabled: boolean
    onSave: (envKey: string, value: string) => void
}) {
    const [expanded, setExpanded] = useState(false)
    const [value, setValue] = useState('')
    const [saved, setSaved] = useState(false)

    // Arctic Crystal category tints — subtle cobalt-adjacent pastels
    const categoryColors: Record<string, { bg: string; fg: string; accent: string }> = {
        soul: { bg: 'rgba(239,68,68,0.06)', fg: 'rgba(180,50,50,0.8)', accent: '#ef4444' },
        sight: { bg: 'rgba(0,71,255,0.05)', fg: 'rgba(0,71,255,0.7)', accent: '#0047FF' },
        truth: { bg: 'rgba(0,71,255,0.05)', fg: 'rgba(0,71,255,0.7)', accent: '#0047FF' },
        output: { bg: 'rgba(22,163,74,0.05)', fg: 'rgba(22,130,60,0.7)', accent: '#16a34a' },
        method: { bg: 'rgba(217,119,6,0.06)', fg: 'rgba(180,100,10,0.8)', accent: '#d97706' },
    }
    const cc = categoryColors[connector.category] || categoryColors.truth

    return (
        <div style={{
            padding: '12px 16px', borderRadius: 12, fontSize: 12,
            background: expanded ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.7)',
            backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)',
            border: `1px solid ${expanded ? '#0047FF20' : '#EAEAEA'}`,
            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            boxShadow: expanded
                ? '0 4px 24px -4px rgba(0,71,255,0.08), 0 0 0 1px rgba(0,71,255,0.06)'
                : '0 1px 3px rgba(0,0,0,0.02)',
        }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {/* Status dot */}
                    <span style={{
                        width: 6, height: 6, borderRadius: '50%', flexShrink: 0,
                        background: saved ? cc.accent : '#D4D4D4',
                        boxShadow: saved ? `0 0 8px ${cc.accent}30` : 'none',
                        transition: 'all 0.4s cubic-bezier(0.4, 0, 0.2, 1)',
                    }} />
                    <div>
                        <div style={{ fontWeight: 500, fontSize: 13, color: '#1a1a1a', letterSpacing: '-0.01em' }}>{connector.label}</div>
                        <div style={{ color: '#888', fontSize: 10.5, marginTop: 2, lineHeight: 1.3, letterSpacing: '0.01em' }}>{connector.desc}</div>
                    </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span style={{
                        fontSize: 9, padding: '3px 10px', borderRadius: 20, letterSpacing: '0.5px',
                        fontWeight: 600, textTransform: 'uppercase',
                        background: cc.bg, color: cc.fg,
                    }}>
                        {connector.category}
                    </span>
                    <button onClick={() => setExpanded(e => !e)} disabled={disabled} style={{
                        background: 'none', border: 'none', cursor: disabled ? 'default' : 'pointer',
                        fontSize: 16, fontWeight: 300, color: expanded ? '#0047FF' : '#bbb',
                        padding: '0 4px', lineHeight: 1,
                        transition: 'color 0.2s ease',
                    }}>{expanded ? '−' : '+'}</button>
                </div>
            </div>
            {expanded && (
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                    <input
                        type="password"
                        placeholder={connector.placeholder}
                        value={value}
                        onChange={e => setValue(e.target.value)}
                        autoFocus
                        style={{
                            flex: 1, padding: '9px 14px', borderRadius: 10, fontSize: 12,
                            background: '#F5F5F5', color: '#1a1a1a',
                            border: '1px solid #E0E0E0',
                            outline: 'none', transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                            letterSpacing: '0.5px',
                        }}
                        onFocus={e => { e.target.style.borderColor = '#0047FF40'; e.target.style.boxShadow = '0 0 0 3px rgba(0,71,255,0.08)' }}
                        onBlur={e => { e.target.style.borderColor = '#E0E0E0'; e.target.style.boxShadow = 'none' }}
                    />
                    <button
                        onClick={() => { if (value.trim()) { onSave(connector.envKey, value.trim()); setValue(''); setExpanded(false); setSaved(true) } }}
                        disabled={!value.trim()}
                        style={{
                            padding: '9px 20px', borderRadius: 10, fontSize: 11, fontWeight: 600,
                            cursor: value.trim() ? 'pointer' : 'default',
                            background: value.trim() ? '#0047FF' : '#F0F0F0',
                            color: value.trim() ? '#fff' : '#bbb',
                            border: 'none', transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                            letterSpacing: '0.3px',
                            boxShadow: value.trim() ? '0 2px 8px rgba(0,71,255,0.25)' : 'none',
                        }}
                    >Save</button>
                </div>
            )}
        </div>
    )
}

export default function SettingsPanel() {
    const {
        selectedModel, setSelectedModel,
        answerLength, setAnswerLength,
        answerTemplate, setAnswerTemplate,
        sourcePolicy, setSourcePolicy,
        chatMode, setChatMode,
        theme, setTheme,
        addToast, backendConnected,
    } = useEdithStore()

    const [geminiKey, setGeminiKey] = useState('')
    const [openaiKey, setOpenaiKey] = useState('')
    const [indexStatus, setIndexStatus] = useState<{ index?: { count?: number; chunks?: number }; version?: string; chroma_dir?: string; data_root?: string;[k: string]: unknown } | null>(null)
    const [isIndexing, setIsIndexing] = useState(false)
    const [modelOptions, setModelOptions] = useState<ModelOption[]>(FALLBACK_MODELS)

    // §NEW: Shared mode status
    const [sharedMode, setSharedMode] = useState<{ enabled: boolean; role?: string } | null>(null)

    // §CRUD: Course management
    const [courses, setCourses] = useState<{ id: string; filename?: string; name: string; description?: string; status?: string }[]>([])
    const [showCourses, setShowCourses] = useState(false)
    const [newCourseName, setNewCourseName] = useState('')
    const [newCourseDesc, setNewCourseDesc] = useState('')
    const fetchCourses = useCallback(async () => {
        try {
            const r = await fetch('/api/courses')
            const d = await r.json()
            const list = Array.isArray(d?.courses) ? d.courses : []
            setCourses(list.map((c: any) => {
                const filename = typeof c?.filename === 'string'
                    ? c.filename
                    : (typeof c?.id === 'string' && c.id.endsWith('.json') ? c.id : undefined)
                const id = String(c?.id || filename || c?.name || c?.title || '').trim()
                return {
                    id: id || `course-${Math.random().toString(36).slice(2, 8)}`,
                    filename,
                    name: String(c?.name || c?.title || c?.course_title || filename || 'Untitled Course'),
                    description: String(c?.description || c?.term || ''),
                    status: typeof c?.status === 'string' ? c.status : undefined,
                }
            }))
        } catch { /* offline */ }
    }, [])

    useEffect(() => {
        fetch('/api/status')
            .then(r => r.json())
            .then(data => setIndexStatus(data))
            .catch(() => { })
        // Fetch shared mode status
        fetch('/api/shared-mode')
            .then(r => r.json())
            .then(d => setSharedMode(d))
            .catch(() => { })
        // Fetch available models dynamically
        fetch('/api/models/discover')
            .then(r => r.json())
            .then(data => {
                if (data.models && Array.isArray(data.models) && data.models.length > 0) {
                    setModelOptions(data.models.map((m: any) => ({
                        value: m.id || m.value || m.name || m,
                        label: m.label || m.display_name || m.name || m.id || m,
                        desc: m.desc || m.description || '',
                    })))
                }
            })
            .catch(() => { /* use fallback models */ })
        // Auto-detect connector status on panel open
        fetch('/api/connectors/hub/live-status')
            .then(r => r.json())
            .then(data => {
                const s = data.summary || {}
                const el = document.getElementById('connectorSummary')
                if (el) el.textContent = `${s.configured}/${s.total} configured`
            })
            .catch(() => { })
        // Fetch NYT rate limit
        fetch('/api/connectors/rate-limits')
            .then(r => r.json())
            .then(data => {
                const el = document.getElementById('nytRateLimit')
                if (el && data.nyt) el.textContent = `NYT: ${data.nyt.remaining}/${data.nyt.daily_limit} remaining`
            })
            .catch(() => { })
    }, [])

    const handleRunIndexing = useCallback(async () => {
        setIsIndexing(true)
        try {
            await fetch('/api/index/run', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ force: false }),
            })
            addToast('success', 'Indexing started')
        } catch {
            addToast('error', 'Failed to start indexing')
        } finally {
            setIsIndexing(false)
        }
    }, [addToast])

    const handleValidateKey = useCallback(async (provider: string, key: string) => {
        if (!key.trim()) return
        try {
            const resp = await fetch('/api/validate-key', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ provider, key }),
            })
            const data = await resp.json()
            if (data.valid) {
                addToast('success', `${provider} key validated`)
            } else {
                addToast('error', `${provider} key invalid: ${data.error || 'unknown error'}`)
            }
        } catch {
            addToast('error', 'Could not validate key — backend offline')
        }
    }, [addToast])

    return (
        <div style={{ padding: '24px', maxWidth: 640, margin: '0 auto', color: 'var(--text-primary)' }}>
            <h2 style={{ marginBottom: 24, fontSize: 20, fontWeight: 600 }}>Settings</h2>

            {/* Model Selection */}
            <section style={{ marginBottom: 28 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10, opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Model</h3>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {modelOptions.map(opt => (
                        <button
                            key={opt.value}
                            onClick={() => setSelectedModel(opt.value)}
                            style={{
                                flex: 1, minWidth: 140,
                                padding: '12px 16px',
                                border: selectedModel === opt.value ? '2px solid var(--accent, #fff)' : '1px solid var(--border, #333)',
                                borderRadius: 8,
                                background: selectedModel === opt.value ? 'var(--bg-active, rgba(255,255,255,0.08))' : 'var(--bg-secondary, #1a1a2e)',
                                color: 'var(--text-primary)',
                                cursor: 'pointer',
                                textAlign: 'left',
                            }}
                        >
                            <div style={{ fontWeight: 600, fontSize: 13 }}>{opt.label}</div>
                            {opt.desc && <div style={{ fontSize: 11, opacity: 0.6, marginTop: 2 }}>{opt.desc}</div>}
                        </button>
                    ))}
                </div>
            </section>

            {/* Answer Defaults */}
            <section style={{ marginBottom: 28 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10, opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Answer Defaults</h3>
                <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                    {(['brief', 'standard', 'exhaustive'] as const).map(len => (
                        <button
                            key={len}
                            onClick={() => setAnswerLength(len)}
                            style={{
                                flex: 1, padding: '8px 12px', borderRadius: 6, fontSize: 12,
                                border: answerLength === len ? '2px solid var(--accent, #fff)' : '1px solid var(--border, #333)',
                                background: answerLength === len ? 'var(--bg-active, rgba(255,255,255,0.08))' : 'transparent',
                                color: 'var(--text-primary)', cursor: 'pointer', textTransform: 'capitalize',
                            }}
                        >{len}</button>
                    ))}
                </div>
                <label style={{ display: 'block', fontSize: 12, marginBottom: 4, opacity: 0.7 }}>Template</label>
                <select
                    value={answerTemplate}
                    onChange={e => setAnswerTemplate(e.target.value)}
                    style={{
                        width: '100%', padding: '8px 12px', borderRadius: 6, fontSize: 13,
                        background: 'var(--bg-secondary, #1a1a2e)', color: 'var(--text-primary)',
                        border: '1px solid var(--border, #333)',
                    }}
                >
                    <option value="default">Default</option>
                    <option value="memo">Memo</option>
                    <option value="exec_summary">Executive Summary</option>
                    <option value="blog">Blog Post</option>
                    <option value="pre_reg">Pre-Registration</option>
                    <option value="annotated_bib">Annotated Bibliography</option>
                </select>
            </section>

            {/* Chat Mode + Source Policy */}
            <section style={{ marginBottom: 28 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10, opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Chat Behavior</h3>
                <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                    {(['grounded', 'general'] as const).map(m => (
                        <button key={m} onClick={() => setChatMode(m)} style={{
                            flex: 1, padding: '8px', borderRadius: 6, fontSize: 12, textTransform: 'capitalize',
                            border: chatMode === m ? '2px solid var(--accent)' : '1px solid var(--border, #333)',
                            background: chatMode === m ? 'var(--bg-active)' : 'transparent',
                            color: 'var(--text-primary)', cursor: 'pointer',
                        }}>{m}</button>
                    ))}
                </div>
                <label style={{ display: 'block', fontSize: 12, marginBottom: 4, opacity: 0.7 }}>Source Policy</label>
                <select
                    value={sourcePolicy}
                    onChange={e => setSourcePolicy(e.target.value as typeof sourcePolicy)}
                    style={{
                        width: '100%', padding: '8px 12px', borderRadius: 6, fontSize: 13,
                        background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border, #333)',
                    }}
                >
                    <option value="files_only">Files Only</option>
                    <option value="web_only">Web Only</option>
                    <option value="files_web">Files + Web</option>
                </select>
            </section>

            {/* Theme */}
            <section style={{ marginBottom: 28 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10, opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Appearance</h3>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {(['dark', 'light', 'solarized', 'nord', 'high-contrast'] as const).map(t => (
                        <button
                            key={t}
                            onClick={() => setTheme(t)}
                            style={{
                                padding: '8px 16px', borderRadius: 6, fontSize: 12, cursor: 'pointer',
                                textTransform: 'capitalize',
                                background: theme === t ? 'var(--accent, #0047FF)' : 'var(--bg-secondary, #1a1a2e)',
                                color: theme === t ? '#fff' : 'var(--text-primary)',
                                border: theme === t ? '2px solid var(--accent, #0047FF)' : '1px solid var(--border, #333)',
                                fontWeight: theme === t ? 600 : 400,
                                transition: 'all 0.2s ease',
                            }}
                        >{t.replace('-', ' ')}</button>
                    ))}
                </div>
            </section>

            {/* API Keys */}
            <section style={{ marginBottom: 28 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10, opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.5px' }}>API Keys</h3>
                <div style={{ marginBottom: 12 }}>
                    <label style={{ display: 'block', fontSize: 12, marginBottom: 4, opacity: 0.7 }}>Google Gemini API Key</label>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <input type="password" value={geminiKey} onChange={e => setGeminiKey(e.target.value)}
                            placeholder="AIza..." style={{
                                flex: 1, padding: '8px 12px', borderRadius: 6, fontSize: 13,
                                background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border, #333)',
                            }} />
                        <button onClick={() => handleValidateKey('gemini', geminiKey)} style={{
                            padding: '8px 12px', borderRadius: 6, fontSize: 12, cursor: 'pointer',
                            background: 'var(--accent, #fff)', color: '#0a0a0a', border: 'none',
                        }}>Validate</button>
                    </div>
                </div>
                <div>
                    <label style={{ display: 'block', fontSize: 12, marginBottom: 4, opacity: 0.7 }}>OpenAI API Key</label>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <input type="password" value={openaiKey} onChange={e => setOpenaiKey(e.target.value)}
                            placeholder="sk-..." style={{
                                flex: 1, padding: '8px 12px', borderRadius: 6, fontSize: 13,
                                background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border, #333)',
                            }} />
                        <button onClick={() => handleValidateKey('openai', openaiKey)} style={{
                            padding: '8px 12px', borderRadius: 6, fontSize: 12, cursor: 'pointer',
                            background: 'var(--accent, #fff)', color: '#0a0a0a', border: 'none',
                        }}>Validate</button>
                    </div>
                </div>
            </section>

            {/* Indexing */}
            <section style={{ marginBottom: 28 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10, opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Indexing</h3>
                {indexStatus && (
                    <div style={{ fontSize: 12, marginBottom: 8, opacity: 0.7 }}>
                        Documents: {indexStatus.index?.count ?? '?'} | Chunks: {indexStatus.index?.chunks ?? '?'}
                    </div>
                )}
                <button
                    onClick={handleRunIndexing}
                    disabled={isIndexing || !backendConnected}
                    style={{
                        padding: '10px 20px', borderRadius: 6, fontSize: 13, cursor: isIndexing ? 'wait' : 'pointer',
                        background: 'var(--accent, #fff)', color: '#0a0a0a', border: 'none', opacity: isIndexing ? 0.6 : 1,
                    }}
                >{isIndexing ? 'Indexing...' : 'Run Indexing'}</button>
            </section>

            {/* §CRUD: Course Management */}
            <section style={{ marginBottom: 28 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10, opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    Courses
                    <button onClick={() => { setShowCourses(!showCourses); if (!showCourses) fetchCourses() }} style={{
                        padding: '4px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer',
                        background: showCourses ? 'var(--accent, #0047FF)' : 'transparent', color: showCourses ? '#fff' : 'var(--text-primary)',
                        border: '1px solid var(--border, #333)', fontWeight: 500,
                    }}>{showCourses ? 'Hide' : 'Manage'}</button>
                </h3>
                {showCourses && (
                    <div>
                        <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
                            <input value={newCourseName} onChange={e => setNewCourseName(e.target.value)} placeholder="Course name..."
                                style={{ flex: 1, padding: '8px 12px', borderRadius: 6, fontSize: 12, background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border, #333)' }} />
                            <input value={newCourseDesc} onChange={e => setNewCourseDesc(e.target.value)} placeholder="Description (optional)..."
                                style={{ flex: 1, padding: '8px 12px', borderRadius: 6, fontSize: 12, background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border, #333)' }} />
                            <button onClick={async () => {
                                if (!newCourseName.trim()) return
                                await fetch('/api/course/create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: newCourseName.trim(), description: newCourseDesc.trim() }) })
                                setNewCourseName(''); setNewCourseDesc(''); fetchCourses()
                            }} style={{
                                padding: '8px 16px', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                                background: 'var(--accent, #0047FF)', color: '#fff', border: 'none',
                            }}>+ Create</button>
                        </div>
                        {courses.length === 0 ? (
                            <div style={{ fontSize: 12, opacity: 0.5, textAlign: 'center', padding: 16 }}>No courses yet. Create one above.</div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                {courses.map((c, i) => (
                                    <div key={c.id || i} style={{
                                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                        padding: '8px 12px', borderRadius: 8, background: 'var(--bg-secondary)', border: '1px solid var(--border, #333)',
                                    }}>
                                        <div>
                                            <div style={{ fontSize: 13, fontWeight: 500 }}>{c.name}</div>
                                            {c.description && <div style={{ fontSize: 11, opacity: 0.5 }}>{c.description}</div>}
                                        </div>
                                        <div style={{ display: 'flex', gap: 4 }}>
                                            <button onClick={async () => {
                                                const newName = prompt('Rename course:', c.name)
                                                if (!newName || newName === c.name) return
                                                await fetch('/api/course/update', {
                                                    method: 'POST',
                                                    headers: { 'Content-Type': 'application/json' },
                                                    body: JSON.stringify({ filename: c.filename || c.id, name: newName }),
                                                })
                                                fetchCourses()
                                            }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', fontSize: 11 }}>Edit</button>
                                            <button onClick={async () => {
                                                if (!confirm(`Delete course "${c.name}"?`)) return
                                                await fetch('/api/course/delete', {
                                                    method: 'DELETE',
                                                    headers: { 'Content-Type': 'application/json' },
                                                    body: JSON.stringify({ filename: c.filename || c.id }),
                                                })
                                                fetchCourses()
                                            }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#f87171', fontSize: 11 }}>Del</button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </section>

            {/* Backend Status */}
            <section style={{ marginBottom: 28 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10, opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.5px' }}>System</h3>
                <div style={{ fontSize: 12, opacity: 0.7 }}>
                    Backend: {backendConnected ? 'Connected' : 'Disconnected'}
                    {indexStatus?.version && ` | Version: ${indexStatus.version}`}
                </div>
                {sharedMode && (
                    <div style={{ fontSize: 12, marginTop: 6, opacity: 0.7 }}>
                        Shared Mode: {sharedMode.enabled ? ` Active (${sharedMode.role || 'user'})` : ' Off'}
                    </div>
                )}
                {indexStatus?.chroma_dir && (
                    <div style={{ fontSize: 12, marginTop: 6, opacity: 0.7 }}>
                        Chroma Dir: {indexStatus.chroma_dir}
                    </div>
                )}
                {indexStatus?.data_root && (
                    <div style={{ fontSize: 12, marginTop: 6, opacity: 0.7 }}>
                        Data Root: {indexStatus.data_root}
                    </div>
                )}
            </section>

            {/* Integrations */}
            <section style={{ marginBottom: 28 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10, opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Integrations</h3>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="settings-integration-btn" title="Pull your Zotero library into E.D.I.T.H."
                        onClick={() => { fetch('/api/zotero/sync', { method: 'POST' }).then(r => r.json()).then(data => addToast('success', `Synced ${data.imported || 0} items from Zotero`)).catch(() => addToast('error', 'Zotero sync failed')) }}
                        disabled={!backendConnected}
                    >Sync Zotero</button>
                    <button className="settings-integration-btn" title="Export chat responses as .docx files"
                        onClick={() => addToast('info', 'Word export available in Chat export menu')}
                    >Word Export (.docx)</button>
                    <button className="settings-integration-btn" title="Re-index all documents in your vault"
                        onClick={() => { fetch('/api/index/run', { method: 'POST' }).then(r => r.json()).then(() => addToast('success', 'Re-indexing started')).catch(() => addToast('error', 'Re-index failed')) }}
                        disabled={!backendConnected}
                    >Re-Index</button>
                    <button className="settings-integration-btn" title="View the Data Processing Agreement"
                        onClick={() => { fetch('/api/trust/dpa').then(r => r.json()).then(d => addToast('info', `DPA: ${d.summary || 'View in System panel'}`)).catch(() => addToast('error', 'DPA unavailable')) }}
                        disabled={!backendConnected}
                    >DPA Viewer</button>
                    <button className="settings-integration-btn" title="Show total fine-tuning and API costs"
                        onClick={() => { fetch('/api/training/costs').then(r => r.json()).then(d => addToast('info', `Training: $${d.total_cost?.toFixed(4) || '0'} total, ${d.runs?.length || 0} runs`)).catch(() => addToast('error', 'Data unavailable')) }}
                        disabled={!backendConnected}
                    >Training Costs</button>
                    <button className="settings-integration-btn" title="Check drive connection and encryption status"
                        onClick={() => { fetch('/api/trust/status').then(r => r.json()).then(d => addToast('info', `Drive: ${d.drive_connected ? 'Connected' : 'Not found'}, Encryption: ${d.encryption || 'Unknown'}`)).catch(() => addToast('error', 'Status unavailable')) }}
                        disabled={!backendConnected}
                    >Security Status</button>
                    <button className="settings-integration-btn" title="Subscribe to email and Slack alerts"
                        onClick={() => { fetch('/api/alerts/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ channels: ['email', 'slack'] }) }).then(r => r.json()).then(() => addToast('success', 'Alert subscription updated')).catch(() => addToast('error', 'Subscription failed')) }}
                        disabled={!backendConnected}
                    >Alert Subscribe</button>
                    <button className="settings-integration-btn" title="Check the status of your fine-tuned model"
                        onClick={() => { fetch('/api/training/finetune-check').then(r => r.json()).then(d => addToast('info', `Fine-tune: ${d.status || 'unknown'} — ${d.fine_tuned_model || 'no model'}`)).catch(() => addToast('error', 'Unavailable')) }}
                        disabled={!backendConnected}
                    >Fine-Tune Status</button>
                    <button className="settings-integration-btn" title="Change the root directory for E.D.I.T.H. data"
                        onClick={() => { const newRoot = prompt('Enter new EDITH data root path:'); if (newRoot) fetch('/api/set_data_root', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: newRoot }) }).then(r => r.json()).then(() => addToast('success', `Data root set to ${newRoot}`)).catch(() => addToast('error', 'Failed')) }}
                        disabled={!backendConnected}
                    >Data Root</button>
                    <button className="settings-integration-btn" title="Load sample research papers for testing"
                        onClick={() => { fetch('/api/sample-data/load', { method: 'POST' }).then(r => r.json()).then(d => addToast('success', `Loaded ${d.count || 'sample'} items`)).catch(() => addToast('error', 'Load failed')) }}
                        disabled={!backendConnected}
                    >Load Samples</button>
                    <button className="settings-integration-btn" title="View available quick prompts for the chat"
                        onClick={() => { fetch('/api/quick-prompts').then(r => r.json()).then(d => addToast('info', `Prompts: ${d.prompts?.map((p: any) => p.label || p).join(', ') || 'none'}`)).catch(() => addToast('error', 'Unavailable')) }}
                        disabled={!backendConnected}
                    >Quick Prompts</button>
                    <button className="settings-integration-btn" title="Check current index version and migration status"
                        onClick={() => { fetch('/api/index/version').then(r => r.json()).then(d => addToast('info', `Index: V${d.version || '?'} — ${d.migrated ? 'Migrated' : 'Not migrated'}`)).catch(() => addToast('error', 'Unavailable')) }}
                        disabled={!backendConnected}
                    >Index Version</button>
                </div>
            </section>

            {/* Connectors Hub */}
            <section style={{ marginBottom: 28 }}>
                <h3 style={{
                    fontSize: 12, fontWeight: 600, marginBottom: 6,
                    color: '#999', textTransform: 'uppercase', letterSpacing: '1.5px',
                }}>Connectors</h3>
                <p style={{ fontSize: 11, color: '#aaa', marginBottom: 16, lineHeight: 1.4 }}>
                    API keys are validated on save, persisted to .env, and loaded immediately.
                </p>

                {/* Status Summary Bar */}
                <div className="connector-status-bar" style={{ marginBottom: 16 }}>
                    <span className="connector-status-bar__label">Status</span>
                    <span className="connector-status-bar__sep" />
                    <span id="connectorSummary" className="connector-status-bar__value">Loading...</span>
                    <span style={{ flex: 1 }} />
                    <span id="nytRateLimit" className="connector-status-bar__rate"></span>
                </div>

                <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                    <button
                        onClick={() => {
                            addToast('info', 'Testing all connectors...')
                            fetch('/api/connectors/test-all', { method: 'POST' })
                                .then(r => r.json())
                                .then(data => {
                                    const c = data.connectors || {}
                                    const summary = data.summary || {}
                                    const lines = Object.entries(c).map(([name, s]: [string, any]) =>
                                        `${s.status === '\u{1f7e2}' ? 'OK' : s.status === '\u{26aa}' ? '--' : 'ERR'} ${name}${s.response_time_ms ? ` (${s.response_time_ms}ms)` : ''}${s.reason ? ` — ${s.reason}` : ''}`
                                    )
                                    addToast('success', `${summary.score} healthy\n${lines.join('\n')}`)
                                    const el = document.getElementById('connectorSummary')
                                    if (el) el.textContent = `${summary.score} connectors healthy`
                                })
                                .catch(() => addToast('error', 'Test failed — backend offline'))
                        }}
                        disabled={!backendConnected}
                        style={{
                            flex: 1, padding: '10px 16px', borderRadius: 10, fontSize: 11, cursor: 'pointer',
                            background: '#0047FF', color: '#fff',
                            border: 'none', fontWeight: 600, letterSpacing: '0.3px',
                            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                            boxShadow: '0 2px 8px rgba(0,71,255,0.2)',
                        }}
                    >Test All</button>

                    <button
                        onClick={() => {
                            fetch('/api/connectors/hub/live-status')
                                .then(r => r.json())
                                .then(data => {
                                    const configured = Object.entries(data.connectors || {})
                                        .filter(([, v]: [string, any]) => v.configured)
                                        .map(([k, v]: [string, any]) => `${v.label}: ${v.env_var}`)
                                    const blob = new Blob([configured.join('\n')], { type: 'text/plain' })
                                    const url = URL.createObjectURL(blob)
                                    const a = document.createElement('a')
                                    a.href = url; a.download = 'edith_connectors.txt'; a.click()
                                    addToast('success', 'Connector config exported')
                                })
                        }}
                        disabled={!backendConnected}
                        style={{
                            padding: '10px 16px', borderRadius: 10, fontSize: 11, cursor: 'pointer',
                            background: 'transparent', color: '#666',
                            border: '1px solid #EAEAEA', fontWeight: 500,
                            letterSpacing: '0.3px', transition: 'all 0.2s ease',
                        }}
                    >Export</button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 6 }}>
                    {([
                        { key: 'anthropic', label: 'Anthropic (Claude)', desc: '200K context reasoning, second opinion', category: 'truth', envKey: 'anthropic', placeholder: 'sk-ant-...' },
                        { key: 'nyt', label: 'New York Times', desc: 'Article Search 1851–present, free 500/day', category: 'truth', envKey: 'nyt', placeholder: 'NYT API key' },
                        { key: 'mendeley_id', label: 'Mendeley — Client ID', desc: 'From dev.mendeley.com/myapps.html', category: 'soul', envKey: 'mendeley_id', placeholder: 'Client ID' },
                        { key: 'mendeley_secret', label: 'Mendeley — Client Secret', desc: 'From the same app registration page', category: 'soul', envKey: 'mendeley_secret', placeholder: 'Client Secret' },
                        { key: 'notion', label: 'Notion', desc: 'Workspace export via internal integration', category: 'output', envKey: 'notion', placeholder: 'secret_...' },
                        { key: 'mathpix_id', label: 'MathPix — App ID', desc: 'Equation image to LaTeX OCR', category: 'output', envKey: 'mathpix_id', placeholder: 'App ID' },
                        { key: 'mathpix_key', label: 'MathPix — App Key', desc: 'From accounts.mathpix.com', category: 'output', envKey: 'mathpix_key', placeholder: 'App Key' },
                        { key: 'google_earth', label: 'Google Earth Engine', desc: 'Authenticated via CLI', category: 'truth', envKey: 'google_earth_project', placeholder: 'GCP Project ID' },
                        { key: 'stata', label: 'Stata', desc: 'Live MLE and sensitivity analysis', category: 'method', envKey: 'stata', placeholder: '/usr/local/stata/stata-mp' },
                        { key: 'openalex', label: 'OpenAlex', desc: 'Bulk paper discovery, free polite pool', category: 'sight', envKey: 'openalex_email', placeholder: 'your.email@university.edu' },
                    ] as const).map(c => (
                        <ConnectorKeyRow
                            key={c.key}
                            connector={c}
                            disabled={!backendConnected}
                            onSave={(envKey, value) => {
                                fetch('/api/settings/connector-key', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ connector: envKey, key: value }),
                                })
                                    .then(r => r.json())
                                    .then(d => {
                                        if (d.saved) {
                                            const validMsg = d.validation?.valid ? ' — key verified' : d.validation?.valid === false ? ' — key may be invalid' : ''
                                            addToast('success', `${c.label} saved to ${d.env_var}${validMsg}`)
                                        }
                                        else addToast('error', d.error || 'Save failed')
                                    })
                                    .catch(() => addToast('error', 'Could not save key — backend offline'))
                            }}
                        />
                    ))}
                </div>

                {/* Mendeley Actions */}
                <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
                    <button
                        onClick={() => {
                            fetch('/api/mendeley/status')
                                .then(r => r.json())
                                .then(d => {
                                    if (d.authenticated) {
                                        addToast('success', 'Mendeley already connected. Use Sync to pull library.')
                                    } else if (d.configured) {
                                        window.open('/oauth/mendeley/start', '_blank')
                                        addToast('info', 'Mendeley OAuth opened — authorize in the new tab')
                                    } else {
                                        addToast('error', 'Set Mendeley Client ID first (click + above)')
                                    }
                                })
                                .catch(() => addToast('error', 'Backend offline'))
                        }}
                        disabled={!backendConnected}
                        style={{
                            flex: 1, padding: '10px 16px', borderRadius: 10, fontSize: 11, cursor: 'pointer',
                            background: 'rgba(239,68,68,0.04)', color: '#666',
                            border: '1px solid rgba(239,68,68,0.15)',
                            fontWeight: 600, letterSpacing: '0.3px',
                            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                        }}
                    >Connect Mendeley</button>
                    <button
                        onClick={() => {
                            addToast('info', 'Library sync starting — this may take a few minutes...')
                            fetch('/api/mendeley/sync', { method: 'POST' })
                                .then(r => r.json())
                                .then(d => {
                                    if (d.error) addToast('error', `Sync failed: ${d.error}`)
                                    else addToast('success', `Synced ${d.total_documents || 0} docs, ${d.pdfs_downloaded || 0} PDFs, ${d.signals_ingested || 0} signals extracted`)
                                })
                                .catch(() => addToast('error', 'Sync failed — check backend'))
                        }}
                        disabled={!backendConnected}
                        style={{
                            flex: 1, padding: '10px 16px', borderRadius: 10, fontSize: 11, cursor: 'pointer',
                            background: 'transparent', color: '#666',
                            border: '1px solid #EAEAEA', fontWeight: 500,
                            letterSpacing: '0.3px', transition: 'all 0.2s ease',
                        }}
                    >Sync Library</button>
                </div>
            </section>
        </div>
    )
}
