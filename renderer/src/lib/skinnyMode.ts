/**
 * §M2-4: Skinny Mode — Lightweight UI for Memory-Constrained Machines
 * =====================================================================
 *
 * When UI_COMPLEXITY=low (set in .env.m2), this module:
 * 1. Injects a `.skinny-mode` CSS class that disables expensive effects
 * 2. Reduces HUD polling frequency from 10s → 30s
 * 3. Disables backdrop-filter blurs and heavy animations
 *
 * On M4 Pro, this is never activated — full visual fidelity.
 */

const UI_COMPLEXITY = (window as any).__EDITH_UI_COMPLEXITY__ ||
    new URLSearchParams(window.location.search).get('ui') || 'full'

const IS_SKINNY = UI_COMPLEXITY === 'low'

/**
 * CSS overrides injected in skinny mode.
 * Nullifies the most GPU-expensive visual effects.
 */
const SKINNY_CSS = `
.skinny-mode * {
  /* Kill all backdrop blurs — saves significant GPU on M2 */
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
.skinny-mode .spine-hw-pulse__dot,
.skinny-mode .pulse-dot,
.skinny-mode [class*="pulse"] {
  animation-duration: 4s !important;  /* Slow down pulse animations */
}
.skinny-mode .lobe-panel,
.skinny-mode .discover-card,
.skinny-mode .ghost-draft-container {
  transition-duration: 0.1s !important;  /* Faster, cheaper transitions */
}
.skinny-mode .neural-hud,
.skinny-mode .atlas-container {
  will-change: auto !important;  /* Remove GPU layer promotion */
}
.skinny-mode .drop-overlay,
.skinny-mode .theme-menu,
.skinny-mode .notification-panel {
  box-shadow: none !important;
  filter: none !important;
}
`

/**
 * Initialize skinny mode if UI_COMPLEXITY=low.
 * Call once on app mount.
 */
export function initSkinnyMode(): boolean {
    if (!IS_SKINNY) return false

    // Inject CSS overrides
    const style = document.createElement('style')
    style.id = 'skinny-mode-overrides'
    style.textContent = SKINNY_CSS
    document.head.appendChild(style)

    // Add class to root element
    document.documentElement.classList.add('skinny-mode')

    console.log('§M2-4: Skinny mode activated — reduced visual complexity')
    return true
}

/**
 * Get the appropriate polling interval based on UI complexity.
 * M2: 30s polling. M4: 10s polling.
 */
export function getHudPollingInterval(): number {
    return IS_SKINNY ? 30_000 : 10_000
}

/**
 * Check if skinny mode is active.
 */
export function isSkinnyMode(): boolean {
    return IS_SKINNY
}

/**
 * Get the recommended animation duration multiplier.
 * Skinny: 0.3x (very fast). Normal: 1x.
 */
export function getAnimationScale(): number {
    return IS_SKINNY ? 0.3 : 1.0
}
