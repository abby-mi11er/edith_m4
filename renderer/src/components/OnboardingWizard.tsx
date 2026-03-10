/**
 * OnboardingWizard — 3-step first-run experience
 * Step 1: Welcome + what E.D.I.T.H. does
 * Step 2: Paste API keys (minimal — just the critical ones)
 * Step 3: Index your first research folder
 */
import { useState, useCallback } from 'react'

interface Props {
    onComplete: () => void
    backendConnected: boolean
}

const STEPS = [
    { title: 'Welcome', subtitle: 'Your research companion is ready' },
    { title: 'Connect', subtitle: 'Paste your API keys to unlock full power' },
    { title: 'Index', subtitle: 'Point E.D.I.T.H. at your research folder' },
]

const CONNECTORS = [
    { key: 'anthropic', label: 'Anthropic (Claude)', placeholder: 'sk-ant-...', required: false },
    { key: 'nyt', label: 'New York Times', placeholder: 'API key', required: false },
    { key: 'notion', label: 'Notion', placeholder: 'secret_...', required: false },
]

export default function OnboardingWizard({ onComplete, backendConnected }: Props) {
    const [step, setStep] = useState(0)
    const [keys, setKeys] = useState<Record<string, string>>({})
    const [saving, setSaving] = useState(false)
    const [indexPath, setIndexPath] = useState('')
    const [indexing, setIndexing] = useState(false)
    const [indexError, setIndexError] = useState<string | null>(null)

    const saveKeys = useCallback(async () => {
        setSaving(true)
        for (const [connector, value] of Object.entries(keys)) {
            if (!value.trim()) continue
            try {
                await fetch('/api/settings/connector-key', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ connector, key: value.trim() }),
                })
            } catch { /* continue */ }
        }
        setSaving(false)
        setStep(2)
    }, [keys])

    const startIndex = useCallback(async () => {
        if (!indexPath.trim()) {
            onComplete()
            return
        }
        setIndexError(null)
        setIndexing(true)
        const trimmed = indexPath.trim()
        try {
            // Treat the provided folder as the active data root for first-run indexing.
            const rootRes = await fetch('/api/set_data_root', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ data_root: trimmed }),
            })
            if (!rootRes.ok) {
                let detail = 'Could not access that folder.'
                try {
                    const body = await rootRes.json()
                    detail = body?.detail || body?.error || detail
                } catch { /* ignore parse errors */ }
                setIndexError(detail)
                return
            }

            const runRes = await fetch('/api/index/run', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ force: false, paths: [trimmed] }),
            })
            if (!runRes.ok) {
                setIndexError('Indexing could not be started. Check backend status and retry.')
                return
            }
        } catch {
            setIndexError('Backend is not reachable. Start Edith backend and retry.')
            return
        } finally {
            setIndexing(false)
        }
        onComplete()
    }, [indexPath, onComplete])

    return (
        <div style={{
            position: 'fixed', inset: 0, zIndex: 10000,
            background: '#FAFAFA',
            display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center',
            fontFamily: '-apple-system, BlinkMacSystemFont, Inter, system-ui, sans-serif',
        }}>
            {/* Progress dots */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 40 }}>
                {STEPS.map((_, i) => (
                    <div key={i} style={{
                        width: i === step ? 24 : 8, height: 8, borderRadius: 4,
                        background: i <= step ? '#0047FF' : '#E0E0E0',
                        transition: 'all 0.4s cubic-bezier(0.4, 0, 0.2, 1)',
                    }} />
                ))}
            </div>

            {/* Card */}
            <div style={{
                width: 480, maxWidth: '90vw',
                background: 'rgba(255,255,255,0.9)',
                backdropFilter: 'blur(20px)',
                borderRadius: 20, border: '1px solid #EAEAEA',
                boxShadow: '0 8px 32px rgba(0,0,0,0.06)',
                padding: '48px 40px',
                transition: 'all 0.4s cubic-bezier(0.4, 0, 0.2, 1)',
            }}>
                <h1 style={{
                    fontSize: 28, fontWeight: 700, color: '#1A1A1A',
                    margin: '0 0 6px', letterSpacing: '-0.5px',
                }}>{STEPS[step].title}</h1>
                <p style={{
                    fontSize: 14, color: '#888', margin: '0 0 32px',
                    lineHeight: 1.5,
                }}>{STEPS[step].subtitle}</p>

                {/* Step 0: Welcome */}
                {step === 0 && (
                    <div>
                        <div style={{ display: 'grid', gap: 12, marginBottom: 32 }}>
                            {[
                                { title: 'Research', desc: 'Search 250M+ papers, NYT archives, policy databases' },
                                { title: 'Analyze', desc: 'Dual-brain AI with causal reasoning and forensic auditing' },
                                { title: 'Write', desc: 'Export to LaTeX, Overleaf, Notion with full citations' },
                            ].map(f => (
                                <div key={f.title} style={{
                                    padding: '14px 18px', borderRadius: 12,
                                    background: 'rgba(0,71,255,0.03)',
                                    border: '1px solid rgba(0,71,255,0.08)',
                                }}>
                                    <div style={{ fontSize: 13, fontWeight: 600, color: '#333', marginBottom: 3 }}>{f.title}</div>
                                    <div style={{ fontSize: 12, color: '#888' }}>{f.desc}</div>
                                </div>
                            ))}
                        </div>
                        <button onClick={() => setStep(1)} style={btnPrimary}>
                            Get Started
                        </button>
                    </div>
                )}

                {/* Step 1: API Keys */}
                {step === 1 && (
                    <div>
                        <div style={{ display: 'grid', gap: 10, marginBottom: 24 }}>
                            {CONNECTORS.map(c => (
                                <div key={c.key}>
                                    <label style={{
                                        fontSize: 11, fontWeight: 600, color: '#666',
                                        display: 'block', marginBottom: 4,
                                        textTransform: 'uppercase', letterSpacing: '0.5px',
                                    }}>{c.label}</label>
                                    <input
                                        type="password"
                                        placeholder={c.placeholder}
                                        value={keys[c.key] || ''}
                                        onChange={e => setKeys(prev => ({ ...prev, [c.key]: e.target.value }))}
                                        style={{
                                            width: '100%', padding: '10px 14px', borderRadius: 10,
                                            border: '1px solid #EAEAEA', background: '#F5F5F5',
                                            fontSize: 13, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                            outline: 'none', boxSizing: 'border-box',
                                            transition: 'border-color 0.2s ease',
                                        }}
                                        onFocus={e => e.target.style.borderColor = '#0047FF40'}
                                        onBlur={e => e.target.style.borderColor = '#EAEAEA'}
                                    />
                                </div>
                            ))}
                        </div>
                        <p style={{ fontSize: 11, color: '#aaa', margin: '0 0 20px' }}>
                            You can add more keys later in Settings. All keys stay local on your machine.
                        </p>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button onClick={() => setStep(2)} style={btnSecondary}>
                                Skip
                            </button>
                            <button onClick={saveKeys} disabled={saving} style={btnPrimary}>
                                {saving ? 'Saving...' : 'Save and Continue'}
                            </button>
                        </div>
                    </div>
                )}

                {/* Step 2: Index */}
                {step === 2 && (
                    <div>
                        <p style={{ fontSize: 13, color: '#666', margin: '0 0 16px', lineHeight: 1.5 }}>
                            Point E.D.I.T.H. at a folder with your research papers, PDFs, or notes.
                            She will index everything for instant recall.
                        </p>
                        {!backendConnected && (
                            <p style={{ fontSize: 12, color: '#b45309', margin: '0 0 12px' }}>
                                Backend is currently offline. Reconnect before indexing.
                            </p>
                        )}
                        <input
                            type="text"
                            placeholder="/Users/you/Research/Papers"
                            value={indexPath}
                            onChange={e => setIndexPath(e.target.value)}
                            style={{
                                width: '100%', padding: '12px 14px', borderRadius: 10,
                                border: '1px solid #EAEAEA', background: '#F5F5F5',
                                fontSize: 13, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                outline: 'none', marginBottom: 20, boxSizing: 'border-box',
                            }}
                            onFocus={e => e.target.style.borderColor = '#0047FF40'}
                            onBlur={e => e.target.style.borderColor = '#EAEAEA'}
                        />
                        {indexError && (
                            <p style={{ fontSize: 12, color: '#dc2626', margin: '0 0 12px' }}>
                                {indexError}
                            </p>
                        )}
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button onClick={onComplete} style={btnSecondary}>
                                Skip for Now
                            </button>
                            <button onClick={startIndex} disabled={indexing || !backendConnected} style={btnPrimary}>
                                {indexing ? 'Indexing...' : 'Index and Finish'}
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Footer */}
            <p style={{
                marginTop: 32, fontSize: 11, color: '#bbb', letterSpacing: '0.5px',
            }}>
                E.D.I.T.H. — Even Dead I'm The Hero
            </p>
        </div>
    )
}

const btnPrimary: React.CSSProperties = {
    flex: 1, padding: '12px 20px', borderRadius: 12,
    background: '#0047FF', color: '#fff', border: 'none',
    fontSize: 13, fontWeight: 600, cursor: 'pointer',
    boxShadow: '0 2px 12px rgba(0,71,255,0.25)',
    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
    letterSpacing: '0.2px',
}

const btnSecondary: React.CSSProperties = {
    padding: '12px 20px', borderRadius: 12,
    background: 'transparent', color: '#888', border: '1px solid #EAEAEA',
    fontSize: 13, fontWeight: 500, cursor: 'pointer',
    transition: 'all 0.2s ease',
}
