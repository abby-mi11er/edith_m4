import { useState, useCallback } from 'react'
import { useEdithStore } from '../store'

/* ── StressTest: Hammer icon that triggers Committee Reviewer ──── */
/* Sends current conversation to Gemini as the "Committee Reviewer" */
/* to find the weakest link in the argument */

export default function StressTest() {
 const { messages } = useEdithStore()
 const [loading, setLoading] = useState(false)
 const [result, setResult] = useState<string | null>(null)
 const [show, setShow] = useState(false)

 const runStressTest = useCallback(async () => {
 setLoading(true)
 setResult(null)
 setShow(true)

 // Get last assistant message as the argument to stress-test
 const lastAssistant = [...messages].reverse().find(m => m.role === 'assistant')
 if (!lastAssistant) {
 setResult('No assistant response to stress-test.')
 setLoading(false)
 return
 }

 try {
 const res = await fetch('/chat', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({
 message: `Act as a Committee Reviewer (the toughest methodologist). Find the weakest link in this argument. Identify: 1) Causal ID Threats, 2) Measurement Validity issues, 3) External validity gaps, 4) Logical fallacies. Be ruthless but specific.\n\nArgument to review:\n${lastAssistant.content}`,
 }),
 })
 const reader = res.body?.getReader()
 const decoder = new TextDecoder()
 let text = ''
 if (reader) {
 while (true) {
 const { done, value } = await reader.read()
 if (done) break
 const chunk = decoder.decode(value)
 const lines = chunk.split('\n')
 for (const line of lines) {
 if (line.startsWith('data: ')) {
 try {
 const data = JSON.parse(line.slice(6))
 if (data.chunk) text += data.chunk
 } catch { /* offline fallback */ }
 }
 }
 }
 }
 setResult(text || 'No issues found.')
 } catch {
 setResult('Stress test failed — check connection.')
 }
 setLoading(false)
 }, [messages])

 return (
 <>
 <button
 className="stress-test-btn"
 onClick={runStressTest}
 title="Stress Test — Find the weakest link"
 disabled={loading}
 >
 {loading ? '...' : 'Run'}
 </button>

 {show && result && (
 <div className="claim-table-overlay" onClick={() => setShow(false)}>
 <div className="claim-table" onClick={e => e.stopPropagation()}>
 <div className="claim-table__header">
 <span className="claim-table__title">Stress Test Results</span>
 <button onClick={() => setShow(false)} style={{
 background: 'none', border: 'none', color: 'var(--text-secondary)',
 cursor: 'pointer', fontSize: '16px'
 }}></button>
 </div>
 <div style={{ padding: '16px 20px', color: 'var(--text-secondary)', fontSize: '14px', lineHeight: 1.7, fontFamily: 'var(--font-serif)', whiteSpace: 'pre-wrap' }}>
 {result}
 </div>
 </div>
 </div>
 )}
 </>
 )
}
