import { useState, useCallback, useRef, useEffect } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import 'react-pdf/dist/Page/AnnotationLayer.css'
import 'react-pdf/dist/Page/TextLayer.css'
import { useTrackpadZoom } from '../hooks/useGestureEngine'

// Use local worker bundle so PDF rendering works offline/Electron.
pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()

interface DocumentViewerProps {
 /** Relative path in DATA_ROOT (from source.rel_path) */
 relPath: string
 /** File name for display */
 fileName: string
 /** If set, jump to this page on open */
 initialPage?: number | null
 /** Close callback */
 onClose: () => void
}

export function DocumentViewer({ relPath, fileName, initialPage, onClose }: DocumentViewerProps) {
 const [numPages, setNumPages] = useState<number | null>(null)
 const [currentPage, setCurrentPage] = useState(initialPage || 1)
 const { zoom: scale, zoomPercent, setZoom: setScale, onTrackpadWheel, zoomIn, zoomOut, resetZoom } = useTrackpadZoom({
 storageKey: 'edith_doc_viewer_zoom',
 min: 0.5,
 max: 3,
 step: 0.1,
 wheelFactor: 0.0022,
 initial: 1,
 })
 const [loading, setLoading] = useState(true)
 const [error, setError] = useState<string | null>(null)
 const containerRef = useRef<HTMLDivElement>(null)

 const isPDF = /\.pdf$/i.test(fileName || relPath)
 const fileUrl = `/api/file?path=${encodeURIComponent(relPath)}`

 // Jump to initial page when specified
 useEffect(() => {
 if (initialPage && initialPage > 0) {
 setCurrentPage(initialPage)
 }
 }, [initialPage])

 const onDocumentLoadSuccess = useCallback(({ numPages }: { numPages: number }) => {
 setNumPages(numPages)
 setLoading(false)
 setError(null)
 }, [])

 const onDocumentLoadError = useCallback((err: Error) => {
 setLoading(false)
 setError(err.message || 'Failed to load document')
 }, [])

 const goPage = (page: number) => {
 const p = Math.max(1, Math.min(page, numPages || 1))
 setCurrentPage(p)
 }

 useEffect(() => {
 const onKeyDown = (e: KeyboardEvent) => {
 if (!(e.metaKey || e.ctrlKey)) return
 if (e.key === '=' || e.key === '+') {
 e.preventDefault()
 zoomIn()
 }
 if (e.key === '-') {
 e.preventDefault()
 zoomOut()
 }
 if (e.key === '0') {
 e.preventDefault()
 resetZoom()
 }
 }
 window.addEventListener('keydown', onKeyDown)
 return () => window.removeEventListener('keydown', onKeyDown)
 }, [resetZoom, zoomIn, zoomOut])

 // Non-PDF fallback: show download link or text
 if (!isPDF) {
 return (
 <div className="doc-viewer">
 <div className="doc-viewer__toolbar">
 <span className="doc-viewer__title">{fileName}</span>
 <div className="doc-viewer__actions">
 <a
 href={fileUrl}
 download={fileName}
 className="inspector-action-btn inspector-action-btn--sm"
 >
 Download
 </a>
 <button className="inspector-close-btn" onClick={onClose}>x</button>
 </div>
 </div>
 <div className="doc-viewer__non-pdf">
 <div className="doc-viewer__non-pdf-icon">doc</div>
 <div>This file type cannot be previewed inline.</div>
 <a href={fileUrl} download={fileName} className="inspector-action-btn inspector-action-btn--primary">
 Download {fileName}
 </a>
 </div>
 </div>
 )
 }

 return (
 <div className="doc-viewer">
 {/* Toolbar */}
 <div className="doc-viewer__toolbar">
 <span className="doc-viewer__title" title={fileName}>{fileName}</span>
 <div className="doc-viewer__nav">
 <button className="doc-viewer__nav-btn" onClick={() => goPage(currentPage - 1)} disabled={currentPage <= 1}>
 &lt;
 </button>
 <span className="doc-viewer__page-info">
 <input
 type="number"
 className="doc-viewer__page-input"
 value={currentPage}
 onChange={(e) => goPage(parseInt(e.target.value, 10) || 1)}
 min={1}
 max={numPages || 1}
 />
 / {numPages || '...'}
 </span>
 <button className="doc-viewer__nav-btn" onClick={() => goPage(currentPage + 1)} disabled={currentPage >= (numPages || 1)}>
 &gt;
 </button>
 </div>
 <div className="doc-viewer__zoom">
 <button className="doc-viewer__nav-btn" onClick={zoomOut}>-</button>
 <span className="doc-viewer__zoom-label" title="Pinch on trackpad or use Cmd/Ctrl +/-">
 {zoomPercent}%
 </span>
 <button className="doc-viewer__nav-btn" onClick={zoomIn}>+</button>
 <button className="doc-viewer__nav-btn" onClick={resetZoom} title="Reset zoom">100</button>
 </div>
 <div className="doc-viewer__actions">
 <a href={fileUrl} download={fileName} className="inspector-action-btn inspector-action-btn--sm">
 Download
 </a>
 <button className="inspector-close-btn" onClick={onClose}>x</button>
 </div>
 </div>

 {/* PDF Canvas */}
 <div
 className="doc-viewer__canvas"
 ref={containerRef}
 onWheel={(e) => { onTrackpadWheel(e) }}
 onDoubleClick={resetZoom}
 >
 {loading && (
 <div className="doc-viewer__loading">
 <div className="loading-dots"><span /><span /><span /></div>
 <div>Loading document...</div>
 </div>
 )}
 {error && (
 <div className="doc-viewer__error">
 <div className="doc-viewer__error-icon">!</div>
 <div>{error}</div>
 <div className="doc-viewer__error-hint">
 The file may not exist at the expected path, or the backend may need to be restarted.
 </div>
 </div>
 )}
 <Document
 file={fileUrl}
 onLoadSuccess={onDocumentLoadSuccess}
 onLoadError={onDocumentLoadError}
 loading={null}
 >
 <Page
 pageNumber={currentPage}
 scale={scale}
 renderTextLayer={true}
 renderAnnotationLayer={true}
 />
 </Document>
 </div>
 </div>
 )
}
