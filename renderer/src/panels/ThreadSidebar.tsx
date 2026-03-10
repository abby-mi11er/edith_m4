import { useState, useMemo } from 'react'
import { useEdithStore } from '../store'

export default function ThreadSidebar() {
 const {
 threads, activeThreadId, createThread, switchThread,
 renameThread, deleteThread, updateThreadSubfield,
 } = useEdithStore()

 const [newName, setNewName] = useState('')
 const [editingId, setEditingId] = useState<string | null>(null)
 const [editName, setEditName] = useState('')

 // Group threads by subfield
 const grouped = useMemo(() => {
 const groups: Record<string, typeof threads> = {}
 for (const t of threads) {
 const key = t.subfield || 'General'
 if (!groups[key]) groups[key] = []
 groups[key].push(t)
 }
 return groups
 }, [threads])

 const handleCreate = () => {
 const name = newName.trim() || `Thread ${threads.length + 1}`
 createThread(name)
 setNewName('')
 }

 const handleRename = (id: string) => {
 if (editName.trim()) renameThread(id, editName.trim())
 setEditingId(null)
 setEditName('')
 }

 const subfields = Object.keys(grouped).sort()

 return (
 <div className="thread-sidebar">
 <div className="thread-sidebar__header">
 <span className="thread-sidebar__title">Threads</span>
 <button className="thread-sidebar__new" onClick={handleCreate} title="New thread">+</button>
 </div>

 <div className="thread-sidebar__create">
 <input
 className="thread-sidebar__input"
 value={newName}
 onChange={e => setNewName(e.target.value)}
 onKeyDown={e => e.key === 'Enter' && handleCreate()}
 placeholder="New thread name…"
 />
 </div>

 <div className="thread-sidebar__list">
 {subfields.map(sf => (
 <div key={sf} className="thread-group">
 <div className="thread-group__label">{sf}</div>
 {grouped[sf].sort((a, b) => b.updatedAt - a.updatedAt).map(t => (
 <div
 key={t.id}
 className={`thread-item ${t.id === activeThreadId ? 'thread-item--active' : ''}`}
 onClick={() => switchThread(t.id)}
 >
 {editingId === t.id ? (
 <input
 className="thread-item__edit"
 value={editName}
 onChange={e => setEditName(e.target.value)}
 onKeyDown={e => {
 if (e.key === 'Enter') handleRename(t.id)
 if (e.key === 'Escape') setEditingId(null)
 }}
 onBlur={() => handleRename(t.id)}
 autoFocus
 onClick={e => e.stopPropagation()}
 />
 ) : (
 <>
 <span className="thread-item__name">{t.name}</span>
 <span className="thread-item__count">{t.messages.length}</span>
 </>
 )}
 <div className="thread-item__actions" onClick={e => e.stopPropagation()}>
 <button onClick={() => { setEditingId(t.id); setEditName(t.name) }} title="Rename"></button>
 <button onClick={() => deleteThread(t.id)} title="Delete">×</button>
 </div>
 </div>
 ))}
 </div>
 ))}

 {threads.length === 0 && (
 <div className="thread-sidebar__empty">
 No threads yet. Create one to organize your research by subfield.
 </div>
 )}
 </div>
 </div>
 )
}
