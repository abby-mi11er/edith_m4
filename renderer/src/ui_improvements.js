/**
 * React UI Improvements Module
 * ==============================
 * Reusable hooks and components for renderer/src:
 *   6.1  Virtualized lists for Library
 *   6.2  Skeleton loaders
 *   6.3  Chat message editing and regeneration
 *   6.4  Drag-and-drop file upload
 *   6.5  Citation click-through
 *   6.6  Responsive layout with collapsible sidebar
 *   6.7  Keyboard navigation within panels
 *   6.8  Export conversations
 *   6.9  Search within chat history
 *   6.10 Accessibility (a11y)
 */

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';

// ---------------------------------------------------------------------------
// 6.1  Virtualized List Hook
// ---------------------------------------------------------------------------

/**
 * useVirtualizedList — renders only visible items for large lists.
 * @param items - Full list of items
 * @param containerHeight - Height of the scroll container in px
 * @param itemHeight - Height of each item in px
 * @returns { visibleItems, startIndex, totalHeight, onScroll, containerRef }
 */
export function useVirtualizedList(items, containerHeight, itemHeight = 48) {
    const [scrollTop, setScrollTop] = useState(0);
    const containerRef = useRef(null);

    const overscan = 5;
    const totalHeight = items.length * itemHeight;
    const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
    const visibleCount = Math.ceil(containerHeight / itemHeight) + 2 * overscan;
    const endIndex = Math.min(items.length, startIndex + visibleCount);
    const visibleItems = items.slice(startIndex, endIndex);
    const offsetY = startIndex * itemHeight;

    const onScroll = useCallback((e) => {
        setScrollTop(e.target.scrollTop);
    }, []);

    return { visibleItems, startIndex, totalHeight, offsetY, onScroll, containerRef };
}


// ---------------------------------------------------------------------------
// 6.2  Skeleton Loader Component Data
// ---------------------------------------------------------------------------

/**
 * useSkeletonLoader — manages loading states with skeleton UI.
 */
export function useSkeletonLoader(initialLoading = true) {
    const [isLoading, setIsLoading] = useState(initialLoading);
    const [error, setError] = useState(null);

    const startLoading = useCallback(() => {
        setIsLoading(true);
        setError(null);
    }, []);

    const stopLoading = useCallback((err = null) => {
        setIsLoading(false);
        if (err) setError(err);
    }, []);

    return { isLoading, error, startLoading, stopLoading };
}

/**
 * CSS class generator for skeleton animations.
 * Use in your CSS: .skeleton-pulse { animation: skeleton-pulse 1.5s infinite; }
 */
export const SKELETON_STYLES = `
@keyframes skeleton-pulse {
    0%, 100% { opacity: 0.4; }
    50% { opacity: 0.8; }
}
.skeleton-line {
    height: 14px;
    background: linear-gradient(90deg, #1e293b 25%, #334155 50%, #1e293b 75%);
    background-size: 200% 100%;
    animation: skeleton-pulse 1.5s ease-in-out infinite;
    border-radius: 4px;
    margin-bottom: 8px;
}
.skeleton-circle {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: #1e293b;
    animation: skeleton-pulse 1.5s ease-in-out infinite;
}
.skeleton-card {
    background: rgba(30, 41, 59, 0.5);
    border-radius: 12px;
    padding: 16px;
    animation: skeleton-pulse 1.5s ease-in-out infinite;
}
`;


// ---------------------------------------------------------------------------
// 6.3  Chat Message Editing & Regeneration
// ---------------------------------------------------------------------------

/**
 * useChatEditing — manage message editing and regeneration.
 */
export function useChatEditing(onSendMessage) {
    const [editingIndex, setEditingIndex] = useState(null);
    const [editText, setEditText] = useState('');

    const startEdit = useCallback((index, currentText) => {
        setEditingIndex(index);
        setEditText(currentText);
    }, []);

    const cancelEdit = useCallback(() => {
        setEditingIndex(null);
        setEditText('');
    }, []);

    const saveEdit = useCallback((messages, setMessages) => {
        if (editingIndex === null) return;

        const updated = [...messages];
        updated[editingIndex] = {
            ...updated[editingIndex],
            content: editText,
            edited: true,
            editedAt: new Date().toISOString(),
        };
        // Remove all messages after the edited one (for regeneration)
        const truncated = updated.slice(0, editingIndex + 1);
        setMessages(truncated);
        setEditingIndex(null);
        setEditText('');

        // Trigger regeneration if it was a user message
        if (updated[editingIndex].role === 'user' && onSendMessage) {
            onSendMessage(editText, true);
        }
    }, [editingIndex, editText, onSendMessage]);

    const regenerate = useCallback((messages, setMessages, index) => {
        // Find the user message before this assistant message
        let userMsgIndex = index - 1;
        while (userMsgIndex >= 0 && messages[userMsgIndex].role !== 'user') {
            userMsgIndex--;
        }
        if (userMsgIndex < 0) return;

        // Truncate after user message and resend
        const truncated = messages.slice(0, userMsgIndex + 1);
        setMessages(truncated);
        if (onSendMessage) {
            onSendMessage(messages[userMsgIndex].content, true);
        }
    }, [onSendMessage]);

    return { editingIndex, editText, setEditText, startEdit, cancelEdit, saveEdit, regenerate };
}


// ---------------------------------------------------------------------------
// 6.4  Drag-and-Drop File Upload
// ---------------------------------------------------------------------------

/**
 * useDragDrop — handle file drag-and-drop with visual feedback.
 */
export function useDragDrop(onFilesDropped) {
    const [isDragging, setIsDragging] = useState(false);
    const dragCounterRef = useRef(0);

    const handleDragEnter = useCallback((e) => {
        e.preventDefault();
        e.stopPropagation();
        dragCounterRef.current++;
        if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
            setIsDragging(true);
        }
    }, []);

    const handleDragLeave = useCallback((e) => {
        e.preventDefault();
        e.stopPropagation();
        dragCounterRef.current--;
        if (dragCounterRef.current === 0) {
            setIsDragging(false);
        }
    }, []);

    const handleDragOver = useCallback((e) => {
        e.preventDefault();
        e.stopPropagation();
    }, []);

    const handleDrop = useCallback((e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
        dragCounterRef.current = 0;

        const files = Array.from(e.dataTransfer.files);
        if (files.length > 0 && onFilesDropped) {
            onFilesDropped(files);
        }
    }, [onFilesDropped]);

    const dragProps = {
        onDragEnter: handleDragEnter,
        onDragLeave: handleDragLeave,
        onDragOver: handleDragOver,
        onDrop: handleDrop,
    };

    return { isDragging, dragProps };
}


// ---------------------------------------------------------------------------
// 6.5  Citation Click-Through
// ---------------------------------------------------------------------------

/**
 * useCitationNavigation — parse and navigate citations in responses.
 */
export function useCitationNavigation(sources) {
    const parseCitations = useCallback((text) => {
        // Match patterns like [1], [Source: filename.pdf], (Author 2024)
        const citations = [];
        const patterns = [
            /\[(\d+)\]/g,                           // [1], [2]
            /\[Source:\s*([^\]]+)\]/gi,             // [Source: file.pdf]
            /\(([A-Z][a-z]+(?:\s+(?:et\s+al\.?|&\s+[A-Z][a-z]+))?,?\s*\d{4})\)/g, // (Author 2024)
        ];

        for (const pattern of patterns) {
            let match;
            while ((match = pattern.exec(text)) !== null) {
                citations.push({
                    text: match[0],
                    value: match[1],
                    start: match.index,
                    end: match.index + match[0].length,
                });
            }
        }

        return citations;
    }, []);

    const findSource = useCallback((citationValue) => {
        if (!sources) return null;

        // Try numeric index
        const num = parseInt(citationValue);
        if (!isNaN(num) && num > 0 && num <= sources.length) {
            return sources[num - 1];
        }

        // Try filename match
        return sources.find(s =>
            s.file_name?.includes(citationValue) ||
            s.title?.includes(citationValue)
        );
    }, [sources]);

    return { parseCitations, findSource };
}


// ---------------------------------------------------------------------------
// 6.6  Responsive Layout Hook
// ---------------------------------------------------------------------------

/**
 * useResponsiveLayout — manages sidebar collapse and responsive breakpoints.
 */
export function useResponsiveLayout() {
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [windowWidth, setWindowWidth] = useState(
        typeof window !== 'undefined' ? window.innerWidth : 1200
    );

    useEffect(() => {
        const handleResize = () => {
            setWindowWidth(window.innerWidth);
            if (window.innerWidth < 768) {
                setSidebarOpen(false);
            }
        };
        window.addEventListener('resize', handleResize);
        handleResize();
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const toggleSidebar = useCallback(() => {
        setSidebarOpen(prev => !prev);
    }, []);

    return {
        sidebarOpen,
        toggleSidebar,
        isMobile: windowWidth < 768,
        isTablet: windowWidth >= 768 && windowWidth < 1024,
        isDesktop: windowWidth >= 1024,
        windowWidth,
    };
}


// ---------------------------------------------------------------------------
// 6.7  Keyboard Navigation
// ---------------------------------------------------------------------------

/**
 * useKeyboardNavigation — arrow key navigation within a panel.
 */
export function useKeyboardNavigation(itemCount, onSelect) {
    const [focusIndex, setFocusIndex] = useState(0);

    const handleKeyDown = useCallback((e) => {
        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                setFocusIndex(prev => Math.min(prev + 1, itemCount - 1));
                break;
            case 'ArrowUp':
                e.preventDefault();
                setFocusIndex(prev => Math.max(prev - 1, 0));
                break;
            case 'Enter':
                e.preventDefault();
                if (onSelect) onSelect(focusIndex);
                break;
            case 'Home':
                e.preventDefault();
                setFocusIndex(0);
                break;
            case 'End':
                e.preventDefault();
                setFocusIndex(itemCount - 1);
                break;
        }
    }, [itemCount, focusIndex, onSelect]);

    return { focusIndex, setFocusIndex, handleKeyDown };
}


// ---------------------------------------------------------------------------
// 6.8  Export Conversations
// ---------------------------------------------------------------------------

/**
 * useExportConversation — export chat history in multiple formats.
 */
export function useExportConversation() {
    const exportAsMarkdown = useCallback((messages, filename = 'conversation') => {
        let md = `# Edith Conversation\n\n`;
        md += `_Exported: ${new Date().toISOString()}_\n\n---\n\n`;

        for (const msg of messages) {
            const role = msg.role === 'user' ? '**You**' : '**Edith**';
            md += `### ${role}\n\n${msg.content}\n\n`;
            if (msg.sources?.length) {
                md += `_Sources: ${msg.sources.map(s => s.file_name || s.title).join(', ')}_\n\n`;
            }
            md += '---\n\n';
        }

        downloadFile(md, `${filename}.md`, 'text/markdown');
    }, []);

    const exportAsJSON = useCallback((messages, filename = 'conversation') => {
        const data = {
            exported_at: new Date().toISOString(),
            message_count: messages.length,
            messages: messages.map(m => ({
                role: m.role,
                content: m.content,
                timestamp: m.timestamp,
                sources: m.sources?.map(s => ({
                    title: s.title,
                    file: s.file_name,
                    page: s.page,
                })),
            })),
        };
        downloadFile(JSON.stringify(data, null, 2), `${filename}.json`, 'application/json');
    }, []);

    const exportAsText = useCallback((messages, filename = 'conversation') => {
        let text = `Edith Conversation — ${new Date().toISOString()}\n\n`;
        for (const msg of messages) {
            const role = msg.role === 'user' ? 'You' : 'Edith';
            text += `[${role}]\n${msg.content}\n\n`;
        }
        downloadFile(text, `${filename}.txt`, 'text/plain');
    }, []);

    return { exportAsMarkdown, exportAsJSON, exportAsText };
}

function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}


// ---------------------------------------------------------------------------
// 6.9  Search Within Chat History
// ---------------------------------------------------------------------------

/**
 * useChatSearch — full-text search across chat messages.
 */
export function useChatSearch(messages) {
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState([]);

    const search = useCallback((query) => {
        setSearchQuery(query);
        if (!query || query.length < 2) {
            setSearchResults([]);
            return;
        }

        const lower = query.toLowerCase();
        const results = [];
        for (let i = 0; i < messages.length; i++) {
            const content = (messages[i].content || '').toLowerCase();
            if (content.includes(lower)) {
                // Find match position
                const matchIndex = content.indexOf(lower);
                const start = Math.max(0, matchIndex - 40);
                const end = Math.min(content.length, matchIndex + query.length + 40);
                const snippet = content.substring(start, end);

                results.push({
                    messageIndex: i,
                    role: messages[i].role,
                    snippet: `...${snippet}...`,
                    matchCount: (content.match(new RegExp(lower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')) || []).length,
                });
            }
        }
        setSearchResults(results);
    }, [messages]);

    const clearSearch = useCallback(() => {
        setSearchQuery('');
        setSearchResults([]);
    }, []);

    return { searchQuery, searchResults, search, clearSearch };
}


// ---------------------------------------------------------------------------
// 6.10  Accessibility Helpers
// ---------------------------------------------------------------------------

/**
 * useAccessibility — WCAG 2.1 AA compliance helpers.
 */
export function useAccessibility() {
    const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
    const [highContrast, setHighContrast] = useState(false);
    const [fontSize, setFontSize] = useState(16);

    useEffect(() => {
        // Check reduced motion preference
        const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
        setPrefersReducedMotion(motionQuery.matches);
        const motionHandler = (e) => setPrefersReducedMotion(e.matches);
        motionQuery.addEventListener('change', motionHandler);

        // Check high contrast
        const contrastQuery = window.matchMedia('(prefers-contrast: high)');
        setHighContrast(contrastQuery.matches);
        const contrastHandler = (e) => setHighContrast(e.matches);
        contrastQuery.addEventListener('change', contrastHandler);

        return () => {
            motionQuery.removeEventListener('change', motionHandler);
            contrastQuery.removeEventListener('change', contrastHandler);
        };
    }, []);

    const increaseFontSize = useCallback(() => {
        setFontSize(prev => Math.min(prev + 2, 24));
    }, []);

    const decreaseFontSize = useCallback(() => {
        setFontSize(prev => Math.max(prev - 2, 12));
    }, []);

    // Announce to screen readers
    const announce = useCallback((message, priority = 'polite') => {
        const el = document.createElement('div');
        el.setAttribute('role', 'status');
        el.setAttribute('aria-live', priority);
        el.setAttribute('aria-atomic', 'true');
        el.style.position = 'absolute';
        el.style.left = '-9999px';
        el.textContent = message;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 3000);
    }, []);

    return {
        prefersReducedMotion,
        highContrast,
        fontSize,
        increaseFontSize,
        decreaseFontSize,
        announce,
    };
}


// ---------------------------------------------------------------------------
// CSS Module for UI Improvements (inject via style tag)
// ---------------------------------------------------------------------------

export const UI_IMPROVEMENT_STYLES = `
/* Drag-and-drop overlay */
.drag-overlay {
    position: fixed;
    inset: 0;
    background: rgba(96, 165, 250, 0.15);
    border: 3px dashed #60a5fa;
    z-index: 1000;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
}
.drag-overlay::after {
    content: 'Drop files to upload';
    font-size: 24px;
    font-weight: 600;
    color: #60a5fa;
}

/* Collapsible sidebar */
.sidebar { transition: width 0.3s ease, opacity 0.3s ease; }
.sidebar.collapsed { width: 0; opacity: 0; overflow: hidden; }
.sidebar-toggle {
    position: absolute;
    top: 12px;
    left: 12px;
    background: rgba(30, 41, 59, 0.8);
    border: 1px solid #334155;
    color: #94a3b8;
    border-radius: 8px;
    padding: 6px 10px;
    cursor: pointer;
    z-index: 100;
}

/* Citation links */
.citation-link {
    color: #60a5fa;
    cursor: pointer;
    text-decoration: underline;
    text-underline-offset: 2px;
}
.citation-link:hover {
    color: #93c5fd;
}

/* Focus indicators for keyboard nav */
.focus-ring:focus-visible {
    outline: 2px solid #60a5fa;
    outline-offset: 2px;
    border-radius: 4px;
}

/* High contrast mode */
@media (prefers-contrast: high) {
    .focus-ring:focus-visible { outline-width: 3px; }
    * { border-color: currentColor !important; }
}

/* Reduced motion */
@media (prefers-reduced-motion: reduce) {
    * { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}

/* Search highlight */
.search-highlight {
    background: rgba(250, 204, 21, 0.3);
    padding: 1px 2px;
    border-radius: 2px;
}

${SKELETON_STYLES}
`;
