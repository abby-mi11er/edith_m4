/**
 * Accessibility (a11y) utilities for E.D.I.T.H.
 *
 * Provides ARIA attributes, focus management, keyboard navigation,
 * and screen reader announcements for all interactive elements.
 *
 * Usage:
 *   import { ariaLabel, useFocusTrap, announce } from '../lib/a11y'
 */

/**
 * Generate ARIA attributes for common UI patterns.
 */
export function ariaButton(label: string, pressed?: boolean) {
    return {
        role: 'button' as const,
        'aria-label': label,
        tabIndex: 0,
        ...(pressed !== undefined && { 'aria-pressed': pressed }),
        onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                    ; (e.target as HTMLElement).click()
            }
        },
    }
}

export function ariaTab(label: string, selected: boolean, panelId: string) {
    return {
        role: 'tab' as const,
        'aria-label': label,
        'aria-selected': selected,
        'aria-controls': panelId,
        tabIndex: selected ? 0 : -1,
    }
}

export function ariaPanel(id: string, labelledBy: string) {
    return {
        role: 'tabpanel' as const,
        id,
        'aria-labelledby': labelledBy,
        tabIndex: 0,
    }
}

export function ariaLive(politeness: 'polite' | 'assertive' = 'polite') {
    return {
        'aria-live': politeness,
        'aria-atomic': true,
    }
}

export function ariaDialog(title: string) {
    return {
        role: 'dialog' as const,
        'aria-modal': true,
        'aria-label': title,
    }
}

/**
 * Screen reader announcement — creates a live region and speaks text.
 */
export function announce(message: string, politeness: 'polite' | 'assertive' = 'polite'): void {
    const el = document.createElement('div')
    el.setAttribute('aria-live', politeness)
    el.setAttribute('aria-atomic', 'true')
    el.setAttribute('style', 'position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden')
    document.body.appendChild(el)

    // Delay to ensure screen reader picks it up
    requestAnimationFrame(() => {
        el.textContent = message
        setTimeout(() => el.remove(), 3000)
    })
}

/**
 * Keyboard navigation helpers
 */
export function handleArrowNavigation(
    e: React.KeyboardEvent,
    items: HTMLElement[],
    currentIndex: number,
    orientation: 'horizontal' | 'vertical' = 'vertical',
): number {
    const prevKey = orientation === 'vertical' ? 'ArrowUp' : 'ArrowLeft'
    const nextKey = orientation === 'vertical' ? 'ArrowDown' : 'ArrowRight'

    let newIndex = currentIndex
    if (e.key === nextKey) {
        e.preventDefault()
        newIndex = (currentIndex + 1) % items.length
    } else if (e.key === prevKey) {
        e.preventDefault()
        newIndex = (currentIndex - 1 + items.length) % items.length
    } else if (e.key === 'Home') {
        e.preventDefault()
        newIndex = 0
    } else if (e.key === 'End') {
        e.preventDefault()
        newIndex = items.length - 1
    }

    items[newIndex]?.focus()
    return newIndex
}

/**
 * Skip to main content link (for keyboard users)
 */
export function SkipLink({ targetId = 'main-content' }: { targetId?: string }) {
    return null // Return React element in actual usage:
    // <a href={`#${targetId}`} className="skip-link">Skip to main content</a>
}

/**
 * Focus trap for modals — keeps Tab within a container.
 */
export function trapFocus(container: HTMLElement): () => void {
    const focusable = container.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
    const first = focusable[0]
    const last = focusable[focusable.length - 1]

    const handler = (e: KeyboardEvent) => {
        if (e.key !== 'Tab') return
        if (e.shiftKey) {
            if (document.activeElement === first) {
                e.preventDefault()
                last?.focus()
            }
        } else {
            if (document.activeElement === last) {
                e.preventDefault()
                first?.focus()
            }
        }
    }

    container.addEventListener('keydown', handler)
    first?.focus()
    return () => container.removeEventListener('keydown', handler)
}


/** Initialize accessibility features */
export function setupA11y(): void {
    // Set up keyboard navigation detection
    document.body.addEventListener('keydown', (e) => {
        if (e.key === 'Tab') {
            document.body.classList.add('keyboard-nav')
        }
    })
    document.body.addEventListener('mousedown', () => {
        document.body.classList.remove('keyboard-nav')
    })
}
