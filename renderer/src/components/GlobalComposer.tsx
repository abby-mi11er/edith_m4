import { useState, useRef, useCallback, useMemo } from 'react'
import { useEdithStore } from '../store'

/* ── §IMP-7.9: GlobalComposer with slash commands ───────────── */
/* Vision icon + command input for power users */

const SLASH_COMMANDS = [
 { cmd: '/audit', label: ' Audit Log', desc: 'Show security audit trail', action: 'audit' },
 { cmd: '/health', label: ' System Health', desc: 'Check infrastructure health score', action: 'health' },
 { cmd: '/simulate', label: ' Simulate', desc: 'Run simulation deck', action: 'simulate' },
 { cmd: '/brief', label: ' Briefing', desc: 'Generate morning briefing', action: 'brief' },
 { cmd: '/committee', label: ' Committee', desc: 'Start committee debate', action: 'committee' },
 { cmd: '/stress', label: ' Stress Test', desc: 'Stress-test current theory', action: 'stress' },
 { cmd: '/costs', label: ' Costs', desc: 'Show session API costs', action: 'costs' },
 { cmd: '/search', label: ' Search', desc: 'Full-text search across indexed docs', action: 'search' },
] as const

export default function GlobalComposer() {
 const { addMessage, setActiveTab } = useEdithStore()
 const [dragOver, setDragOver] = useState(false)
 const [expanded, setExpanded] = useState(false)
 const [input, setInput] = useState('')
 const [showSlashMenu, setShowSlashMenu] = useState(false)
 const fileInputRef = useRef<HTMLInputElement>(null)
 const inputRef = useRef<HTMLInputElement>(null)

 const handleDrop = (e: React.DragEvent) => {
 e.preventDefault()
 setDragOver(false)
 const files = e.dataTransfer.files
 if (files.length > 0) {
 handleFile(files[0])
 }
 }

 const handleFile = (file: File) => {
 const msg = `[Attached: ${file.name} (${(file.size / 1024).toFixed(0)} KB)] — Analyze this document.`
 addMessage({ role: 'user', content: msg, id: `vision-${Date.now()}`, timestamp: Date.now() })
 setActiveTab('chat')
 }

 // §IMP-7.9: Filter slash commands
 const filteredCommands = useMemo(() => {
 if (!input.startsWith('/')) return []
 const query = input.toLowerCase()
 return SLASH_COMMANDS.filter(c => c.cmd.startsWith(query) || c.label.toLowerCase().includes(query.slice(1)))
 }, [input])

 // §IMP-7.9: Execute slash command
 const executeCommand = useCallback((action: string, query?: string) => {
 switch (action) {
 case 'audit':
 case 'health':
 case 'costs':
 case 'brief': {
 const msg = `/${action}${query ? ' ' + query : ''}`
 addMessage({ role: 'user', content: msg, id: `cmd-${Date.now()}`, timestamp: Date.now() })
 setActiveTab('chat')
 break
 }
 case 'simulate':
 setActiveTab('cockpit')
 break
 case 'committee':
 setActiveTab('cockpit')
 break
 case 'stress':
 addMessage({ role: 'user', content: '/stress-test', id: `cmd-${Date.now()}`, timestamp: Date.now() })
 setActiveTab('chat')
 break
 case 'search':
 addMessage({ role: 'user', content: `/search ${query || ''}`, id: `cmd-${Date.now()}`, timestamp: Date.now() })
 setActiveTab('chat')
 break
 }
 setInput('')
 setExpanded(false)
 setShowSlashMenu(false)
 }, [addMessage, setActiveTab])

 const handleKeyDown = (e: React.KeyboardEvent) => {
 if (e.key === 'Enter' && input.trim()) {
 const cmd = SLASH_COMMANDS.find(c => input.startsWith(c.cmd))
 if (cmd) {
 const query = input.slice(cmd.cmd.length).trim()
 executeCommand(cmd.action, query)
 } else {
 // Default: send as chat
 addMessage({ role: 'user', content: input, id: `gc-${Date.now()}`, timestamp: Date.now() })
 setActiveTab('chat')
 setInput('')
 setExpanded(false)
 }
 }
 if (e.key === 'Escape') {
 setExpanded(false)
 setInput('')
 setShowSlashMenu(false)
 }
 }

 const handleInputChange = (value: string) => {
 setInput(value)
 setShowSlashMenu(value.startsWith('/') && value.length >= 1)
 }

 return (
 <div
 className={`global-composer ${dragOver ? 'global-composer--dragover' : ''} ${expanded ? 'global-composer--expanded' : ''}`}
 onDragOver={e => { e.preventDefault(); setDragOver(true) }}
 onDragLeave={() => setDragOver(false)}
 onDrop={handleDrop}
 >
 {expanded ? (
 <div style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', position: 'relative' }}>
 <span style={{ fontSize: 14, opacity: 0.5 }}>/</span>
 <input
 ref={inputRef}
 value={input}
 onChange={e => handleInputChange(e.target.value)}
 onKeyDown={handleKeyDown}
 placeholder="Type / for commands, or ask anything..."
 autoFocus
 style={{
 background: 'transparent', border: 'none', color: 'inherit',
 outline: 'none', flex: 1, fontSize: 13, fontFamily: 'inherit',
 }}
 />
 <button
 onClick={() => { setExpanded(false); setInput(''); setShowSlashMenu(false) }}
 style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 12 }}
 >
 esc
 </button>

 {/* §IMP-7.9: Slash command autocomplete menu */}
 {showSlashMenu && filteredCommands.length > 0 && (
 <div style={{
 position: 'absolute', bottom: '100%', left: 0, right: 0,
 background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)',
 borderRadius: 8, padding: 4, marginBottom: 4,
 boxShadow: '0 -4px 16px rgba(0,0,0,0.3)', zIndex: 100,
 }}>
 {filteredCommands.map(c => (
 <button
 key={c.cmd}
 onClick={() => executeCommand(c.action)}
 style={{
 display: 'flex', alignItems: 'center', gap: 8,
 width: '100%', padding: '8px 12px', border: 'none',
 background: 'transparent', color: 'var(--text-primary)',
 cursor: 'pointer', borderRadius: 6, fontSize: 13,
 textAlign: 'left',
 }}
 onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-tertiary)')}
 onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
 >
 <span>{c.label}</span>
 <span style={{ color: 'var(--text-secondary)', fontSize: 11, marginLeft: 'auto' }}>{c.desc}</span>
 </button>
 ))}
 </div>
 )}
 </div>
 ) : (
 <div
 style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}
 onClick={(e) => { e.stopPropagation(); setExpanded(true); }}
 title="Type / for commands, drop files for analysis"
 >
 <span className="global-composer__icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg></span>
 <span className="global-composer__label">Vision</span>
 <span style={{ fontSize: 11, opacity: 0.4, marginLeft: 4 }}>/cmd</span>
 </div>
 )}
 <input
 ref={fileInputRef}
 type="file"
 accept="image/*,.pdf,.docx,.txt"
 style={{ display: 'none' }}
 onChange={e => {
 if (e.target.files?.[0]) handleFile(e.target.files[0])
 }}
 />
 </div>
 )
}
