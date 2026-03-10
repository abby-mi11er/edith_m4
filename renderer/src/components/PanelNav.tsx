import { startTransition, useState, useRef, useEffect, useCallback } from 'react'
import { useEdithStore } from '../store'

/* ── 5-Panel Navigation with Dropdown Tool Menus ──────────── */

interface NavItem { id: string; label: string; icon: string }
interface NavSection { section: string; items: NavItem[] }

const PANEL_SECTIONS: NavSection[] = [
    {
        section: 'Research', items: [
            { id: 'chat', label: 'Winnie', icon: 'W' },
            { id: 'documents', label: 'Library', icon: 'L' },
            { id: 'search', label: 'Discover', icon: 'D' },
            { id: 'home', label: 'Home', icon: 'H' },
        ]
    },
    {
        section: 'Tools', items: [
            { id: 'tools', label: 'Vibe Coder', icon: 'VC' },
            { id: 'forensic', label: 'Methods Lab', icon: 'ML' },
            { id: 'atlas', label: 'Paper Dive', icon: 'PD' },
            { id: 'map', label: 'Citations', icon: 'Ci' },
            { id: 'notes', label: 'Notes', icon: 'N' },
            { id: 'datasets', label: 'Datasets', icon: 'Ds' },
        ]
    },
    {
        section: 'Advanced', items: [
            { id: 'causal', label: 'Causal Lab', icon: 'CL' },
            { id: 'socratic', label: 'Socratic', icon: 'So' },
            { id: 'oracle', label: 'Oracle', icon: 'Or' },
            { id: 'missions', label: 'Missions', icon: 'Mi' },
            { id: 'agent', label: 'Agent', icon: 'Ag' },
            { id: 'hud', label: 'System Health', icon: 'SH' },
            { id: 'runs', label: 'Training', icon: 'Tr' },
            { id: 'doctor', label: 'Doctor', icon: 'Dr' },
            { id: 'rhythm', label: 'Rhythm', icon: 'Rh' },
            { id: 'devops', label: 'DevOps', icon: 'DO' },
        ]
    },
    {
        section: 'Settings', items: [
            { id: 'settings', label: 'Settings', icon: 'S' },
        ]
    },
]

export default function PanelNav() {
    const { activeTab, setActiveTab } = useEdithStore()
    const [openSection, setOpenSection] = useState<string | null>(null)
    const [driveStatus, setDriveStatus] = useState<'online' | 'offline' | 'checking'>('checking')
    const [parkingBrain, setParkingBrain] = useState(false)
    const navRef = useRef<HTMLDivElement>(null)
    const tabsRef = useRef<HTMLDivElement>(null)
    const dragState = useRef({ active: false, moved: false, startX: 0, scrollLeft: 0, pointerId: -1 })
    const suppressClickUntil = useRef(0)
    const [tabsDragging, setTabsDragging] = useState(false)

    // Find which section the active tab belongs to
    const activeSection = PANEL_SECTIONS.find(s =>
        s.items.some(i => i.id === activeTab)
    )?.section || 'Chat'

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (navRef.current && !navRef.current.contains(e.target as Node)) {
                setOpenSection(null)
            }
        }
        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpenSection(null)
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [])

    // Check drive status
    useEffect(() => {
        const checkDrive = async () => {
            try {
                const res = await fetch('/api/doctor')
                const data = await res.json()
                setDriveStatus(data.status === 'ok' || data.status === 'healthy' ? 'online' : 'offline')
            } catch {
                setDriveStatus('offline')
            }
        }
        checkDrive()
        const iv = setInterval(checkDrive, 15000)
        return () => clearInterval(iv)
    }, [])

    // Park Brain
    const parkBrain = useCallback(async () => {
        setParkingBrain(true)
        try {
            await fetch('/api/doctor/heal', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'safe_eject' }),
            })
        } catch { /* expected if server shuts down */ }
        setTimeout(() => setParkingBrain(false), 3000)
    }, [])

    const handleTabsWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
        const el = tabsRef.current
        if (!el || el.scrollWidth <= el.clientWidth) return
        const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX
        if (Math.abs(delta) < 1) return
        el.scrollLeft += delta
        // Keep vertical page scrolling natural; only lock default on horizontal-intent gestures.
        if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
            e.preventDefault()
        }
        setOpenSection(null)
    }, [])

    const handleTabsPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        const target = e.target as HTMLElement | null
        // Never treat dropdown interaction as strip-dragging.
        if (target?.closest('.panel-nav__dropdown')) return
        const el = tabsRef.current
        if (!el || el.scrollWidth <= el.clientWidth) return
        if (e.button !== 0) return
        dragState.current.active = true
        dragState.current.moved = false
        dragState.current.startX = e.clientX
        dragState.current.scrollLeft = el.scrollLeft
        dragState.current.pointerId = e.pointerId
    }, [])

    const finishTabsDrag = useCallback((pointerId: number) => {
        const el = tabsRef.current
        if (el && el.hasPointerCapture(pointerId)) {
            el.releasePointerCapture(pointerId)
        }
        if (dragState.current.moved) {
            // Ignore only the synthetic click emitted immediately after a drag release.
            suppressClickUntil.current = performance.now() + 40
        }
        dragState.current.active = false
        dragState.current.moved = false
        dragState.current.pointerId = -1
        window.setTimeout(() => setTabsDragging(false), 0)
    }, [])

    const handleTabsPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragState.current.active) return
        const el = tabsRef.current
        if (!el) return
        const delta = e.clientX - dragState.current.startX
        if (Math.abs(delta) > 4) {
            if (!dragState.current.moved) {
                dragState.current.moved = true
                setOpenSection(null)
                setTabsDragging(true)
                if (!el.hasPointerCapture(e.pointerId)) {
                    el.setPointerCapture(e.pointerId)
                }
            }
        }
        if (!dragState.current.moved) {
            return
        }
        el.scrollLeft = dragState.current.scrollLeft - delta
        e.preventDefault()
    }, [])

    const handleTabsPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragState.current.active) return
        finishTabsDrag(e.pointerId)
    }, [finishTabsDrag])

    const handleTabsClickCapture = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
        if (performance.now() > suppressClickUntil.current) return
        e.preventDefault()
        e.stopPropagation()
    }, [])

    const handleToolClick = useCallback((id: string) => {
        startTransition(() => setActiveTab(id))
        setOpenSection(null)
    }, [setActiveTab])

    // Get active tool label for breadcrumb
    const activeItem = PANEL_SECTIONS
        .flatMap(s => s.items)
        .find(i => i.id === activeTab)

    return (
        <div className="panel-nav" ref={navRef} role="navigation" aria-label="Panel navigation">
            <div
                ref={tabsRef}
                className={`panel-nav__tabs ${tabsDragging ? 'panel-nav__tabs--dragging' : ''}`}
                onWheel={handleTabsWheel}
                onPointerDown={handleTabsPointerDown}
                onPointerMove={handleTabsPointerMove}
                onPointerUp={handleTabsPointerUp}
                onPointerCancel={handleTabsPointerUp}
                onClickCapture={handleTabsClickCapture}
            >
                {PANEL_SECTIONS.map(section => {
                    const isActive = section.section === activeSection
                    const isOpen = openSection === section.section
                    const isSingleItem = section.items.length === 1

                    return (
                        <div
                            key={section.section}
                            className={`panel-nav__tab-wrapper`}
                        >
                            <button
                                className={`panel-nav__tab ${isActive ? 'panel-nav__tab--active' : ''} ${isOpen ? 'panel-nav__tab--open' : ''}`}
                                onClick={() => {
                                    if (isSingleItem) {
                                        handleToolClick(section.items[0].id)
                                    } else {
                                        setOpenSection(isOpen ? null : section.section)
                                    }
                                }}
                                aria-expanded={isOpen}
                                aria-haspopup={!isSingleItem}
                            >
                                <span className="panel-nav__tab-label">{section.section}</span>
                                {!isSingleItem && (
                                    <span className={`panel-nav__tab-chevron ${isOpen ? 'panel-nav__tab-chevron--open' : ''}`}>
                                        ▾
                                    </span>
                                )}
                            </button>

                            {/* Dropdown menu */}
                            {isOpen && !isSingleItem && (
                                <div className="panel-nav__dropdown">
                                    {section.items.map(item => (
                                        <button
                                            key={item.id}
                                            className={`panel-nav__dropdown-item ${activeTab === item.id ? 'panel-nav__dropdown-item--active' : ''}`}
                                            onClick={() => handleToolClick(item.id)}
                                        >
                                            <span className="panel-nav__dropdown-icon">{item.icon}</span>
                                            <span className="panel-nav__dropdown-label">{item.label}</span>
                                            {activeTab === item.id && (
                                                <span className="panel-nav__dropdown-check">✓</span>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )
                })}
            </div>

            {/* Active tool breadcrumb + drive status */}
            <div className="panel-nav__status">
                {activeItem && (
                    <span className="panel-nav__active-tool">
                        {activeItem.icon} {activeItem.label}
                    </span>
                )}
                <div className="panel-nav__drive-status">
                    {driveStatus === 'online' && (
                        <button
                            className={`panel-nav__park-btn ${parkingBrain ? 'panel-nav__park-btn--active' : ''}`}
                            onClick={parkBrain}
                            disabled={parkingBrain}
                            title="Safely eject Bolt drive"
                        >
                            {parkingBrain ? 'Parking...' : 'Park'}
                        </button>
                    )}
                    <span className={`panel-nav__drive-dot panel-nav__drive-dot--${driveStatus}`}
                        title={`Disk: ${driveStatus}`} />
                </div>
            </div>
        </div>
    )
}
