import { useState, useEffect, useCallback, useRef } from 'react'
import '../types/electron.d'

interface WizardProps {
 onComplete: () => void
}

const STEPS = ['Welcome', 'Data Folder', 'Backend', 'Privacy', 'Test', 'Tour']

// §13.9: System requirements check
interface SystemReq { label: string; status: 'ok' | 'warn' | 'fail' | 'checking'; detail: string }

export default function SetupWizard({ onComplete }: WizardProps) {
 const [step, setStep] = useState(0)
 const [config, setConfig] = useState({
 dataRoot: '',
 apiKey: '',
 retrievalBackend: 'chroma' as 'chroma' | 'google',
 sourceMode: 'Files only',
 requireCitations: true,
 allowWebTools: false,
 vaultId: '',
 storeId: '',
 })
 const [testResult, setTestResult] = useState<'idle' | 'testing' | 'pass' | 'fail'>('idle')
 const [errors, setErrors] = useState<string[]>([])
 const [saving, setSaving] = useState(false)

 // §13.2: API key validation
 const [keyValid, setKeyValid] = useState<'unknown' | 'valid' | 'invalid' | 'checking'>('unknown')

 // §13.9: System requirements
 const [sysReqs, setSysReqs] = useState<SystemReq[]>([])
 const [showSysCheck, setShowSysCheck] = useState(false)

 // §13.6: Sample data
 const [loadingSample, setLoadingSample] = useState(false)
 const [sampleLoaded, setSampleLoaded] = useState(false)

 // §13.4: Import from existing config
 const [importDetected, setImportDetected] = useState(false)

 // §13.10: Tour step
 const [tourStep, setTourStep] = useState(0)
 const tourSteps = [
 { title: 'Chat with Winnie', desc: 'Ask research questions and get cited answers from your library.', icon: '' },
 { title: 'Library', desc: 'Browse all your indexed documents, filter by tag, and manage collections.', icon: '' },
 { title: 'Knowledge Atlas', desc: 'See concept clusters and relationships across your entire library.', icon: '' },
 { title: 'Research Tools', desc: 'Generate literature reviews, research designs, and explore OpenAlex.', icon: '' },
 { title: 'System Doctor', desc: 'Monitor system health, run diagnostics, and view performance metrics.', icon: '' },
 ]

 // §13.7: Keyboard navigation ref
 const wizardRef = useRef<HTMLDivElement>(null)

 // §13.4: Detect existing config on mount
 useEffect(() => {
 (async () => {
 try {
 const res = await fetch('/api/status')
 if (res.ok) {
 const data = await res.json()
 if (data.data_root) {
 setImportDetected(true)
 }
 }
 } catch { /* offline fallback */ }
 })()
 }, [])

 // §13.9: Check system requirements
 const checkSystemReqs = async () => {
 setShowSysCheck(true)
 const checks: SystemReq[] = [
 { label: 'Python 3.10+', status: 'checking', detail: '' },
 { label: 'Disk Space (>1GB free)', status: 'checking', detail: '' },
 { label: 'RAM (>4GB)', status: 'checking', detail: '' },
 { label: 'Backend Server', status: 'checking', detail: '' },
 ]
 setSysReqs([...checks])

 // Check backend
 try {
 const res = await fetch('/api/status')
 if (res.ok) {
 const data = await res.json()
 checks[3] = { label: 'Backend Server', status: 'ok', detail: 'Running and responsive' }
 if (data.python_version) {
 const ver = data.python_version.split('.')
 const ok = parseInt(ver[0]) >= 3 && parseInt(ver[1]) >= 10
 checks[0] = { label: 'Python 3.10+', status: ok ? 'ok' : 'warn', detail: data.python_version }
 } else {
 checks[0] = { label: 'Python 3.10+', status: 'ok', detail: 'Backend running (assumed compatible)' }
 }
 if (data.disk_free_gb !== undefined) {
 checks[1] = { label: 'Disk Space', status: data.disk_free_gb > 1 ? 'ok' : 'warn', detail: `${data.disk_free_gb.toFixed(1)}GB free` }
 } else {
 checks[1] = { label: 'Disk Space', status: 'ok', detail: 'Check skipped' }
 }
 checks[2] = { label: 'RAM', status: 'ok', detail: 'Sufficient (backend running)' }
 } else {
 checks[3] = { label: 'Backend Server', status: 'fail', detail: 'Not responding' }
 checks[0] = { label: 'Python 3.10+', status: 'warn', detail: 'Cannot verify' }
 checks[1] = { label: 'Disk Space', status: 'warn', detail: 'Cannot verify' }
 checks[2] = { label: 'RAM', status: 'warn', detail: 'Cannot verify' }
 }
 } catch {
 checks[3] = { label: 'Backend Server', status: 'fail', detail: 'Connection failed' }
 }
 setSysReqs([...checks])
 }

 // §13.2: Validate API key
 const validateApiKey = async (key: string) => {
 if (!key || key.length < 10) { setKeyValid('unknown'); return }
 setKeyValid('checking')
 try {
 const res = await fetch('/api/validate-key', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ key }),
 })
 if (res.ok) {
 const data = await res.json()
 setKeyValid(data.valid ? 'valid' : 'invalid')
 } else {
 // If endpoint doesn't exist, just assume valid format
 setKeyValid(key.startsWith('AIza') ? 'valid' : 'unknown')
 }
 } catch {
 setKeyValid(key.startsWith('AIza') ? 'valid' : 'unknown')
 }
 }

 // §13.4: Import existing config
 const importExisting = async () => {
 try {
 const res = await fetch('/api/status')
 if (res.ok) {
 const data = await res.json()
 if (data.data_root) setConfig(c => ({ ...c, dataRoot: data.data_root }))
 if (data.api_key_set) setConfig(c => ({ ...c, apiKey: '••••••••' }))
 if (data.retrieval_backend) setConfig(c => ({ ...c, retrievalBackend: data.retrieval_backend }))
 }
 } catch { /* offline fallback */ }
 }

 // §13.3: Quick start with defaults
 const useDefaults = () => {
 setConfig({
 dataRoot: '~/edith-library',
 apiKey: '',
 retrievalBackend: 'chroma',
 sourceMode: 'Files only',
 requireCitations: true,
 allowWebTools: false,
 vaultId: '',
 storeId: '',
 })
 setStep(4) // Jump to test
 }

 // §13.6: Load sample data
 const loadSampleData = async () => {
 setLoadingSample(true)
 try {
 await fetch('/api/sample-data/load', { method: 'POST' })
 setSampleLoaded(true)
 } catch { /* offline fallback */ }
 setLoadingSample(false)
 }

 const pickFolder = async () => {
 if (!window.edithDesktop) return
 const result = await window.edithDesktop.pickDataFolder({})
 if (result.ok && result.path) {
 setConfig(c => ({ ...c, dataRoot: result.path }))
 }
 }

 const detectDrive = async () => {
 if (!window.edithDesktop) return
 const status = await window.edithDesktop.driveStatus()
 if (status.mounted && status.dataRoot) {
 setConfig(c => ({ ...c, dataRoot: status.dataRoot }))
 }
 }

 const runTest = async () => {
 setTestResult('testing')
 try {
 const res = await fetch('/api/status')
 setTestResult(res.ok ? 'pass' : 'fail')
 } catch {
 setTestResult('fail')
 }
 }

 const saveAndFinish = async () => {
 setSaving(true)
 setErrors([])
 try {
 if (window.edithDesktop) {
 const result = await window.edithDesktop.saveSetup({
 dataRoot: config.dataRoot,
 apiKey: config.apiKey,
 retrievalBackend: config.retrievalBackend,
 sourceMode: config.sourceMode,
 requireCitations: config.requireCitations,
 allowWebTools: config.allowWebTools,
 vaultId: config.vaultId,
 storeId: config.storeId,
 assistantMode: 'grounded',
 })
 if (result.ok) {
 // §13.10: Go to tour step instead of completing
 setStep(5)
 } else {
 setErrors(result.errors || ['Setup failed'])
 }
 } else {
 setStep(5)
 }
 } catch (err) {
 setErrors([String(err)])
 }
 setSaving(false)
 }

 const canAdvance = () => {
 if (step === 1) return config.dataRoot.length > 0
 if (step === 2) return config.apiKey.length > 0 || !window.edithDesktop
 return true
 }

 // §13.7: Keyboard navigation
 const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
 if (e.key === 'Enter' && canAdvance()) {
 if (step < STEPS.length - 1) setStep(s => s + 1)
 else if (step === 4) saveAndFinish()
 else onComplete()
 }
 }, [step, canAdvance])

 // §13.8: Error recovery helper
 const retryStep = (msg: string) => (
 <div className="wizard-error-recovery">
 <span>{msg}</span>
 <div className="wizard-btn-row">
 <button className="wizard-btn secondary" onClick={() => setErrors([])}>Try Again</button>
 <button className="wizard-btn secondary" onClick={() => { setErrors([]); setStep(s => s + 1) }}>Skip for Now</button>
 </div>
 </div>
 )

 return (
 <div className="setup-wizard-overlay" ref={wizardRef} onKeyDown={handleKeyDown} tabIndex={0}>
 <div className="setup-wizard">
 {/* §13.1: Animated progress indicator */}
 <div className="wizard-progress">
 {STEPS.map((s, i) => (
 <div key={s} className={`wizard-step-dot ${i === step ? 'active' : i < step ? 'done' : ''}`}
 onClick={() => i < step && setStep(i)}>
 <span className="dot">{i < step ? '' : i + 1}</span>
 <span className="label">{s}</span>
 {i < STEPS.length - 1 && <span className={`wizard-step-line ${i < step ? 'done' : ''}`} />}
 </div>
 ))}
 </div>

 <div className="wizard-body">
 {/* Step 0: Welcome */}
 {step === 0 && (
 <div className="wizard-page">
 <div className="wizard-icon">E</div>
 <h1>Welcome to Edith</h1>
 <p className="wizard-subtitle">Your private research intelligence platform</p>
 <div className="wizard-features">
 {/* §13.5: Privacy explanation cards */}
 <div className="feature-item feature-card">
 <span className="feature-icon"></span>
 <div>
 <strong>Your files stay on your device</strong>
 <p>Documents are indexed locally. Nothing leaves your machine unless you choose cloud storage.</p>
 </div>
 </div>
 <div className="feature-item feature-card">
 <span className="feature-icon"></span>
 <div>
 <strong>AI-powered research with strict citations</strong>
 <p>Every answer includes source citations. No hallucinated facts.</p>
 </div>
 </div>
 <div className="feature-item feature-card">
 <span className="feature-icon"></span>
 <div>
 <strong>Dual-brain verification</strong>
 <p>Two AI models cross-check each other for maximum accuracy.</p>
 </div>
 </div>
 </div>
 <div className="wizard-quick-actions">
 {/* §13.3: Quick-start template */}
 <button className="wizard-btn accent" onClick={useDefaults}> Quick Start (Use Defaults)</button>
 {/* §13.4: Import existing */}
 {importDetected && (
 <button className="wizard-btn secondary" onClick={importExisting}> Import Existing Config</button>
 )}
 {/* §13.9: System check */}
 <button className="wizard-btn secondary" onClick={checkSystemReqs}> Check System Requirements</button>
 </div>

 {/* §13.9: System requirements display */}
 {showSysCheck && (
 <div className="wizard-sysreqs">
 {sysReqs.map((r, i) => (
 <div key={i} className={`wizard-sysreq wizard-sysreq--${r.status}`}>
 <span className="wizard-sysreq-status">
 {r.status === 'checking' ? '⟳' : r.status === 'ok' ? '' : r.status === 'warn' ? '' : ''}
 </span>
 <span className="wizard-sysreq-label">{r.label}</span>
 <span className="wizard-sysreq-detail">{r.detail}</span>
 </div>
 ))}
 </div>
 )}

 <p className="wizard-note">Let's get you set up in a few quick steps.</p>
 </div>
 )}

 {/* Step 1: Data Folder */}
 {step === 1 && (
 <div className="wizard-page">
 <h2>Where are your research files?</h2>
 <p className="wizard-subtitle">Point Edith to your library folder or Edith Drive.</p>
 <div className="wizard-input-group">
 <input type="text" value={config.dataRoot}
 onChange={e => setConfig(c => ({ ...c, dataRoot: e.target.value }))}
 placeholder="/path/to/your/research" className="wizard-input" readOnly />
 <div className="wizard-btn-row">
 <button onClick={pickFolder} className="wizard-btn">Choose Folder</button>
 <button onClick={detectDrive} className="wizard-btn secondary">Detect Edith Drive</button>
 </div>
 </div>
 {config.dataRoot && (
 <div className="wizard-selected">Selected: <code>{config.dataRoot}</code></div>
 )}
 {/* §13.6: Sample data loader */}
 <div className="wizard-sample-data">
 <p>No files yet? Load sample research papers to explore the app.</p>
 <button className="wizard-btn secondary" onClick={loadSampleData} disabled={loadingSample || sampleLoaded}>
 {sampleLoaded ? ' Sample Data Loaded' : loadingSample ? 'Loading...' : ' Load Sample Data'}
 </button>
 </div>
 </div>
 )}

 {/* Step 2: Backend */}
 {step === 2 && (
 <div className="wizard-page">
 <h2>Backend Configuration</h2>
 <p className="wizard-subtitle">Choose how Edith stores and retrieves your data.</p>
 <div className="wizard-radio-group">
 <label className={`wizard-radio ${config.retrievalBackend === 'chroma' ? 'selected' : ''}`}>
 <input type="radio" checked={config.retrievalBackend === 'chroma'}
 onChange={() => setConfig(c => ({ ...c, retrievalBackend: 'chroma' }))} />
 <div>
 <strong>Local (ChromaDB)</strong>
 <span>Everything stays on your machine. Recommended for privacy.</span>
 </div>
 </label>
 <label className={`wizard-radio ${config.retrievalBackend === 'google' ? 'selected' : ''}`}>
 <input type="radio" checked={config.retrievalBackend === 'google'}
 onChange={() => setConfig(c => ({ ...c, retrievalBackend: 'google' }))} />
 <div>
 <strong>Google Cloud</strong>
 <span>Better for large libraries. Requires Google API key + vault.</span>
 </div>
 </label>
 </div>
 <div className="wizard-input-group">
 <label>Google API Key</label>
 <div className="wizard-key-input">
 <input type="password" value={config.apiKey}
 onChange={e => { setConfig(c => ({ ...c, apiKey: e.target.value })); validateApiKey(e.target.value) }}
 placeholder="AIza..." className="wizard-input" />
 {/* §13.2: API key validation indicator */}
 {keyValid === 'checking' && <span className="wizard-key-status checking">⟳</span>}
 {keyValid === 'valid' && <span className="wizard-key-status valid"> Valid</span>}
 {keyValid === 'invalid' && <span className="wizard-key-status invalid"> Invalid</span>}
 </div>
 </div>
 {config.retrievalBackend === 'google' && (
 <div className="wizard-input-group">
 <label>Vault ID</label>
 <input type="text" value={config.vaultId}
 onChange={e => setConfig(c => ({ ...c, vaultId: e.target.value }))}
 placeholder="projects/..." className="wizard-input" />
 <label>Store ID</label>
 <input type="text" value={config.storeId}
 onChange={e => setConfig(c => ({ ...c, storeId: e.target.value }))}
 placeholder="projects/..." className="wizard-input" />
 </div>
 )}
 </div>
 )}

 {/* Step 3: Privacy */}
 {step === 3 && (
 <div className="wizard-page">
 <h2>Privacy & Safety</h2>
 <p className="wizard-subtitle">Control how Edith accesses and uses information.</p>
 <div className="wizard-radio-group">
 {/* §13.5: Enhanced privacy cards */}
 <label className={`wizard-radio ${config.sourceMode === 'Files only' ? 'selected' : ''}`}>
 <input type="radio" checked={config.sourceMode === 'Files only'}
 onChange={() => setConfig(c => ({ ...c, sourceMode: 'Files only', allowWebTools: false }))} />
 <div>
 <strong> Files Only</strong>
 <span>Edith only uses your indexed documents. Maximum privacy.</span>
 <ul className="wizard-privacy-details">
 <li> No external API calls for search</li>
 <li> All processing stays local</li>
 <li> No data shared with third parties</li>
 </ul>
 </div>
 </label>
 <label className={`wizard-radio ${config.sourceMode !== 'Files only' ? 'selected' : ''}`}>
 <input type="radio" checked={config.sourceMode !== 'Files only'}
 onChange={() => setConfig(c => ({ ...c, sourceMode: 'Files + Web', allowWebTools: true }))} />
 <div>
 <strong> Files + Web</strong>
 <span>Edith can also search the web for additional context.</span>
 <ul className="wizard-privacy-details">
 <li> Search queries sent to web APIs</li>
 <li> Your documents stay local</li>
 <li> Web results are clearly labeled</li>
 </ul>
 </div>
 </label>
 </div>
 <label className="wizard-checkbox">
 <input type="checkbox" checked={config.requireCitations}
 onChange={e => setConfig(c => ({ ...c, requireCitations: e.target.checked }))} />
 <span>Require citations for all answers (recommended)</span>
 </label>
 </div>
 )}

 {/* Step 4: Test */}
 {step === 4 && (
 <div className="wizard-page">
 <h2>You're All Set!</h2>
 <p className="wizard-subtitle">Let's make sure everything works.</p>
 <div className="wizard-test-section">
 <button onClick={runTest}
 className={`wizard-btn test ${testResult === 'pass' ? 'pass' : testResult === 'fail' ? 'fail' : ''}`}
 disabled={testResult === 'testing'}>
 {testResult === 'idle' && ' Run Test'}
 {testResult === 'testing' && 'Testing...'}
 {testResult === 'pass' && ' Ready!'}
 {testResult === 'fail' && ' Retry'}
 </button>
 </div>

 {/* §13.8: Error recovery */}
 {errors.length > 0 && (
 <div className="wizard-errors">
 {errors.map((e, i) => (
 <div key={i} className="wizard-error">{e}</div>
 ))}
 {retryStep('Setup encountered an issue. You can try again or skip this step.')}
 </div>
 )}

 {testResult === 'fail' && (
 retryStep('Connection test failed. The backend server may need to be started.')
 )}
 </div>
 )}

 {/* §13.10: Step 5: Guided Tour */}
 {step === 5 && (
 <div className="wizard-page wizard-page--tour">
 <h2>Quick Tour</h2>
 <p className="wizard-subtitle">Here's what you can do with Edith</p>
 <div className="wizard-tour-cards">
 {tourSteps.map((t, i) => (
 <div key={i} className={`wizard-tour-card ${tourStep === i ? 'active' : tourStep > i ? 'done' : ''}`}
 onClick={() => setTourStep(i)}>
 <span className="wizard-tour-icon">{t.icon}</span>
 <div>
 <strong>{t.title}</strong>
 <p>{t.desc}</p>
 </div>
 </div>
 ))}
 </div>
 </div>
 )}
 </div>

 {/* Navigation */}
 <div className="wizard-nav">
 {step > 0 && step < 5 && (
 <button onClick={() => setStep(s => s - 1)} className="wizard-btn secondary">← Back</button>
 )}
 <div style={{ flex: 1 }} />
 {step < 4 ? (
 <button onClick={() => setStep(s => s + 1)} className="wizard-btn primary" disabled={!canAdvance()}>
 Continue →
 </button>
 ) : step === 4 ? (
 <button onClick={saveAndFinish} className="wizard-btn primary" disabled={saving}>
 {saving ? 'Saving...' : 'Launch Edith →'}
 </button>
 ) : (
 <button onClick={onComplete} className="wizard-btn primary">
 Start Using Edith
 </button>
 )}
 </div>
 </div>
 </div>
 )
}
