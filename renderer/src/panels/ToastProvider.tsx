import { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react'
import type { ReactNode } from 'react'

interface Toast {
 id: number
 message: string
 type: 'info' | 'success' | 'warning' | 'error'
 duration: number
}

interface ToastContextType {
 addToast: (message: string, type?: Toast['type'], duration?: number) => void
}

const ToastContext = createContext<ToastContextType>({ addToast: () => { } })

export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
 const [toasts, setToasts] = useState<Toast[]>([])
 const idRef = useRef(0)

 const addToast = useCallback((message: string, type: Toast['type'] = 'info', duration = 4000) => {
 const id = ++idRef.current
 setToasts(prev => [...prev, { id, message, type, duration }])
 setTimeout(() => {
 setToasts(prev => prev.filter(t => t.id !== id))
 }, duration)
 }, [])

 // Listen for custom toast events from useApiAction hook
 useEffect(() => {
 const handler = (e: Event) => {
 const { type, message } = (e as CustomEvent).detail
 addToast(message, type, type === 'error' ? 5000 : 3000)
 }
 window.addEventListener('edith-toast', handler)
 return () => window.removeEventListener('edith-toast', handler)
 }, [addToast])

 const removeToast = useCallback((id: number) => {
 setToasts(prev => prev.filter(t => t.id !== id))
 }, [])

 return (
 <ToastContext.Provider value={{ addToast }}>
 {children}
 <div className="toast-container" aria-live="polite" aria-atomic="false" role="log">
 {toasts.map(t => (
 <div
 key={t.id}
 className={`toast toast--${t.type}`}
 onClick={() => removeToast(t.id)}
 role="status"
 aria-label={`${t.type}: ${t.message}`}
 tabIndex={0}
 onKeyDown={(e) => e.key === 'Escape' && removeToast(t.id)}
 >
 <span className="toast__icon" aria-hidden="true">
 {t.type === 'success' && '+'}
 {t.type === 'error' && 'x'}
 {t.type === 'warning' && '!'}
 {t.type === 'info' && 'i'}
 </span>
 <span className="toast__message">{t.message}</span>
 </div>
 ))}
 </div>
 </ToastContext.Provider>
 )
}
