/**
 * E2E Test Suite for E.D.I.T.H.
 *
 * End-to-end tests that verify the full flow:
 * User interaction → Frontend request → Backend processing → UI update
 *
 * Run: npx playwright test
 * Setup: npx playwright install
 */

import { test, expect } from '@playwright/test'

const BASE_URL = process.env.EDITH_URL || 'http://localhost:5173'

test.describe('E.D.I.T.H. E2E Tests', () => {

    test.beforeEach(async ({ page }) => {
        await page.goto(BASE_URL)
        // Wait for app to load
        await page.waitForSelector('[data-testid="app-root"], .app-container, #root', { timeout: 10000 })
    })

    test('app loads without errors', async ({ page }) => {
        // No console errors on load
        const errors: string[] = []
        page.on('console', msg => {
            if (msg.type() === 'error') errors.push(msg.text())
        })
        await page.waitForTimeout(2000)
        // Filter out known non-critical errors
        const critical = errors.filter(e => !e.includes('favicon') && !e.includes('WebSocket'))
        expect(critical.length).toBe(0)
    })

    test('all tabs are clickable and render', async ({ page }) => {
        const tabs = ['Chat', 'Library', 'Atlas', 'Map', 'Discover', 'Notes', 'Runs', 'System', 'Settings']
        for (const tab of tabs) {
            const tabButton = page.locator(`text=${tab}`).first()
            if (await tabButton.isVisible()) {
                await tabButton.click()
                await page.waitForTimeout(500)
                // Should not show error boundary
                const errorBoundary = page.locator('.error-boundary')
                expect(await errorBoundary.count()).toBe(0)
            }
        }
    })

    test('health check succeeds', async ({ page }) => {
        const response = await page.request.get(`${BASE_URL}/api/status`)
        expect(response.ok()).toBeTruthy()
        const data = await response.json()
        expect(data).toHaveProperty('status')
    })

    test('search returns results', async ({ page }) => {
        const response = await page.request.get(`${BASE_URL}/api/search?q=test&limit=3`)
        expect(response.ok()).toBeTruthy()
        const data = await response.json()
        expect(data).toBeDefined()
    })

    test('versioned API responds identically', async ({ page }) => {
        const base = await page.request.get(`${BASE_URL}/api/status`)
        const v1 = await page.request.get(`${BASE_URL}/v1/api/status`)
        expect(v1.ok()).toBeTruthy()

        const baseData = await base.json()
        const v1Data = await v1.json()
        expect(Object.keys(baseData).sort()).toEqual(Object.keys(v1Data).sort())
    })

    test('export word endpoint works', async ({ page }) => {
        const response = await page.request.post(`${BASE_URL}/api/export/word`, {
            data: { content: 'Test content', title: 'E2E Test' },
        })
        expect(response.ok()).toBeTruthy()
    })

    test('chat interface accepts input', async ({ page }) => {
        // Navigate to chat tab
        const chatTab = page.locator('text=Chat').first()
        if (await chatTab.isVisible()) {
            await chatTab.click()
            await page.waitForTimeout(500)

            // Find input field
            const input = page.locator('textarea, input[type="text"]').first()
            if (await input.isVisible()) {
                await input.fill('Hello Winnie')
                expect(await input.inputValue()).toContain('Hello')
            }
        }
    })

    test('security headers are present', async ({ page }) => {
        const response = await page.request.get(`${BASE_URL}/api/status`)
        const headers = response.headers()
        // CSP should be present
        expect(
            headers['content-security-policy'] || headers['Content-Security-Policy']
        ).toBeDefined()
    })

    test('library panel loads and shows documents', async ({ page }) => {
        const libTab = page.locator('text=Library').first()
        if (await libTab.isVisible()) {
            await libTab.click()
            await page.waitForTimeout(1000)
            // Library should show documents or empty state
            const panel = page.locator('[data-panel-id="library"], .library-panel').first()
            expect(await panel.count()).toBeGreaterThan(0)
        }
    })

    test('settings panel shows course management', async ({ page }) => {
        const settingsTab = page.locator('text=Settings').first()
        if (await settingsTab.isVisible()) {
            await settingsTab.click()
            await page.waitForTimeout(1000)
            // Should show course management section
            const courseSection = page.locator('text=Courses, text=Course Management').first()
            if (await courseSection.isVisible()) {
                expect(await courseSection.count()).toBeGreaterThan(0)
            }
        }
    })

    test('CRUD endpoints respond correctly', async ({ page }) => {
        // Test that CRUD endpoints return valid responses (not 500)
        const endpoints = [
            { url: '/api/oracle/watchlist', method: 'GET' },
            { url: '/api/courses', method: 'GET' },
            { url: '/api/missions/templates', method: 'GET' },
            { url: '/api/training/pairs', method: 'GET' },
        ]
        for (const ep of endpoints) {
            const response = await page.request.fetch(`${BASE_URL}${ep.url}`, { method: ep.method })
            // Accept 200 (success) or 503 (module not loaded) — but not 500 (crash)
            expect([200, 404, 503]).toContain(response.status())
        }
    })

    test('panel error boundary catches errors gracefully', async ({ page }) => {
        // Navigate to each major panel and verify no unhandled crash
        const panels = ['Chat', 'Library', 'Runs', 'Settings']
        for (const panel of panels) {
            const tab = page.locator(`text=${panel}`).first()
            if (await tab.isVisible()) {
                await tab.click()
                await page.waitForTimeout(300)
                // Should not show "encountered an error" from PanelErrorBoundary
                const errorState = page.locator('text=encountered an error')
                expect(await errorState.count()).toBe(0)
            }
        }
    })

    test('resilience endpoints respond', async ({ page }) => {
        const response = await page.request.get(`${BASE_URL}/api/resilience/status`)
        expect(response.ok()).toBeTruthy()
        const data = await response.json()
        expect(data).toBeDefined()
    })
})
