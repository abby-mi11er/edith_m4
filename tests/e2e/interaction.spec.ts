import { test, expect } from '@playwright/test'

const BASE_URL = process.env.EDITH_URL || 'http://localhost:5173'

async function maybeDismissOnboarding(page: import('@playwright/test').Page) {
    const getStarted = page.locator('button', { hasText: 'Get Started' }).first()
    const hasOnboarding = await getStarted.isVisible({ timeout: 1200 }).catch(() => false)
    if (!hasOnboarding) return

    await getStarted.click()

    const skipConnect = page.locator('button', { hasText: 'Skip' }).first()
    if (await skipConnect.isVisible({ timeout: 5000 }).catch(() => false)) {
        await skipConnect.click()
    }

    const skipIndex = page.locator('button', { hasText: 'Skip for Now' }).first()
    if (await skipIndex.isVisible({ timeout: 5000 }).catch(() => false)) {
        await skipIndex.click()
    }
}

async function loadApp(page: import('@playwright/test').Page) {
    await page.goto(BASE_URL)
    await page.waitForSelector('[data-testid="app-root"], .app-container, #root', { timeout: 15000 })
    await maybeDismissOnboarding(page)
    await page.waitForSelector('.panel-nav__tabs', { timeout: 15000 })
}

async function seedDenseChatHistory(page: import('@playwright/test').Page) {
    await page.addInitScript(() => {
        const now = Date.now()
        const longBlock = Array.from({ length: 8 }, (_, i) => `Detail line ${i + 1}: replicated content for scroll testing.`).join('\n')
        const seeded = Array.from({ length: 36 }, (_, i) => ([
            {
                id: `u-${i}`,
                role: 'user',
                content: `Question ${i + 1}?`,
                timestamp: now + (i * 2),
            },
            {
                id: `a-${i}`,
                role: 'assistant',
                content: `Answer ${i + 1}\n\n${longBlock}\n\n${longBlock}`,
                timestamp: now + (i * 2) + 1,
            },
        ])).flat()
        localStorage.setItem('edith_chat_history', JSON.stringify(seeded))
        localStorage.setItem('edith_onboarding_complete', '1')
    })
}

test.describe('Interaction UX', () => {
    test('trackpad-style wheel scroll moves panel tabs on narrow widths', async ({ page }) => {
        await page.setViewportSize({ width: 240, height: 900 })
        await loadApp(page)

        const tabs = page.locator('.panel-nav__tabs').first()
        const hasOverflow = await tabs.evaluate(el => el.scrollWidth > el.clientWidth)
        expect(hasOverflow).toBeTruthy()

        const start = await tabs.evaluate(el => el.scrollLeft)
        await tabs.dispatchEvent('wheel', { deltaY: 220, deltaX: 0, bubbles: true, cancelable: true })
        await page.waitForTimeout(100)
        const end = await tabs.evaluate(el => el.scrollLeft)

        expect(end).toBeGreaterThan(start)
    })

    test('dragging tab strip does not break tab clicking', async ({ page }) => {
        await page.setViewportSize({ width: 240, height: 900 })
        await loadApp(page)

        const tabs = page.locator('.panel-nav__tabs').first()
        const box = await tabs.boundingBox()
        expect(box).not.toBeNull()
        if (!box) return

        await page.mouse.move(box.x + box.width - 12, box.y + box.height / 2)
        await page.mouse.down()
        await page.mouse.move(box.x + 12, box.y + box.height / 2, { steps: 8 })
        await page.mouse.up()
        await page.waitForTimeout(120)

        const contextTab = page.locator('.panel-nav__tab', { hasText: 'Context' }).first()
        await contextTab.click()
        const docsItem = page.locator('.panel-nav__dropdown-item', { hasText: 'Documents' }).first()
        await docsItem.click()

        const saved = await page.evaluate(() => localStorage.getItem('edith_session') || '')
        expect(saved).toContain('"tab":"documents"')
    })

    test('dropdown tool selections are clickable and update active tool', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 })
        await loadApp(page)

        const toolsTab = page.locator('.panel-nav__tab', { hasText: 'Tools' }).first()
        await toolsTab.click()

        const hudItem = page.locator('.panel-nav__dropdown-item', { hasText: 'Neural HUD' }).first()
        await expect(hudItem).toBeVisible()
        await hudItem.click()

        const saved = await page.evaluate(() => localStorage.getItem('edith_session') || '')
        expect(saved).toContain('"tab":"hud"')
    })

    test('chat wheel on composer area scrolls history up and down', async ({ page }) => {
        await seedDenseChatHistory(page)
        await page.setViewportSize({ width: 1280, height: 900 })
        await loadApp(page)

        const chatTab = page.locator('.panel-nav__tab', { hasText: 'Chat' }).first()
        await chatTab.click()
        const winnieItem = page.locator('.panel-nav__dropdown-item', { hasText: 'Winnie' }).first()
        if (await winnieItem.isVisible({ timeout: 500 }).catch(() => false)) {
            await winnieItem.click()
        }

        const messages = page.locator('.chat-messages').first()
        await expect(messages).toBeVisible()

        const maxScroll = await messages.evaluate(el => {
            el.scrollTop = el.scrollHeight
            return el.scrollHeight - el.clientHeight
        })
        expect(maxScroll).toBeGreaterThan(400)

        const inputArea = page.locator('.chat-input-area').first()
        const start = await messages.evaluate(el => el.scrollTop)

        await inputArea.dispatchEvent('wheel', { deltaY: -420, deltaX: 0, bubbles: true, cancelable: true })
        await page.waitForTimeout(80)
        const afterUp = await messages.evaluate(el => el.scrollTop)
        expect(afterUp).toBeLessThan(start)

        await inputArea.dispatchEvent('wheel', { deltaY: 420, deltaX: 0, bubbles: true, cancelable: true })
        await page.waitForTimeout(80)
        const afterDown = await messages.evaluate(el => el.scrollTop)
        expect(afterDown).toBeGreaterThan(afterUp)
    })
})
