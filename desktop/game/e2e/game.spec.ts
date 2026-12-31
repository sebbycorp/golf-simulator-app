import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { MockTracker } from './mock-tracker'

const ARTIFACTS = 'e2e/artifacts'

async function waitForGame(page: Page): Promise<void> {
  await expect(page.locator('.loading-screen')).toHaveCount(0, { timeout: 60_000 })
  const overlay = page.locator('.title-overlay')
  if (await overlay.count()) {
    await overlay.getByRole('button', { name: 'GOLF MODE' }).click({ force: true, timeout: 90_000 })
    await expect(overlay).toHaveCount(0)
  }
  await expect(page.locator('canvas.stage')).toBeVisible()
}

async function canvasStats(page: Page): Promise<{ unique: number; samples: number }> {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas.stage') as HTMLCanvasElement | null
    if (!canvas) return { unique: 0, samples: 0 }
    const copy = document.createElement('canvas')
    copy.width = canvas.width
    copy.height = canvas.height
    const ctx = copy.getContext('2d')
    if (!ctx) return { unique: 0, samples: 0 }
    ctx.drawImage(canvas, 0, 0)
    const data = ctx.getImageData(0, 0, copy.width, copy.height).data
    const colors = new Set<string>()
    let samples = 0
    for (let i = 0; i < data.length; i += 64) {
      colors.add(`${data[i]},${data[i + 1]},${data[i + 2]}`)
      samples += 1
    }
    return { unique: colors.size, samples }
  })
}

test.describe('Range Shot desktop', () => {
  test('loads assets with no console errors and renders both modes', async ({ page }) => {
    const errors: string[] = []
    const failed: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('response', (response) => {
      const url = response.url()
      if (url.includes('/assets/') && response.status() >= 400) failed.push(`${response.status()} ${url}`)
    })
    page.on('requestfailed', (request) => {
      if (request.url().includes('/assets/')) failed.push(`failed ${request.url()}`)
    })

    const tracker = new MockTracker()
    await tracker.start()
    try {
      await page.goto('/')
      await waitForGame(page)
      await tracker.waitForClient()
      expect(failed, failed.join('\n')).toEqual([])
      expect(errors, errors.join('\n')).toEqual([])

      const golf = await canvasStats(page)
      expect(golf.unique).toBeGreaterThan(8)

      await page.getByRole('button', { name: 'HOME RUN DERBY' }).click({ force: true, timeout: 90_000 })
      await expect(page.locator('.baseball-hud')).toBeVisible()
      await page.waitForTimeout(500)
      const baseball = await canvasStats(page)
      expect(baseball.unique).toBeGreaterThan(8)

      mkdirSync(ARTIFACTS, { recursive: true })
      await page.screenshot({ path: `${ARTIFACTS}/baseball_mode.png`, timeout: 90_000, animations: 'disabled' })
      await page.getByRole('button', { name: 'GOLF MODE' }).click({ force: true, timeout: 90_000 })
      await expect(page.locator('.golf-hud')).toBeVisible()
      await page.screenshot({ path: `${ARTIFACTS}/golf_mode.png`, timeout: 90_000, animations: 'disabled' })
    } finally {
      await tracker.stop()
    }
  })

  test('fake tracker shots update golf and baseball HUDs', async ({ page }) => {
    const tracker = new MockTracker()
    await tracker.start()
    try {
      await page.goto('/')
      await waitForGame(page)
      await tracker.waitForClient()

      tracker.send({ type: 'status', cameras: 'DUAL AR0234 200FPS', ball: 'BALL LOCKED', sport: 'golf' })
      await expect(page.locator('.pill.good')).toHaveText('BALL LOCKED')

      tracker.sendShot({ type: 'shot', sport: 'golf', speedMph: 167, launchDeg: 11.2, sprayDeg: 1.4 })
      await expect(page.locator('.golf-hud')).toContainText('297')
      await expect(page.locator('.golf-hud')).toContainText('338')
      await expect(page.locator('.golf-hud')).toContainText('167')
      await expect(page.locator('.golf-hud')).toContainText('11.2')
      await expect(page.locator('.golf-hud')).toContainText('171')
      await expect(page.locator('.golf-hud')).toContainText('16 YDS R')
      await expect(page.locator('.wind-banner')).toContainText('CALM')
      await expect(page.locator('.callout')).toBeVisible({ timeout: 30_000 })
      await expect(page.locator('.banner')).toHaveText('PLACE A NEW BALL DOWN', { timeout: 30_000 })
      const rest = await page.evaluate(() => {
        return (window as unknown as { __rangeShotRest?: { ballY: number; terrainY: number; restYards: number; totalYards: number } }).__rangeShotRest
      })
      expect(rest).toBeTruthy()
      expect(rest!.ballY).toBeGreaterThan(rest!.terrainY)
      expect(Math.abs(rest!.restYards - rest!.totalYards)).toBeLessThan(1.5)

      tracker.sendShot({ type: 'shot', sport: 'golf', speedMph: 167, launchDeg: 11.2, sprayDeg: 1.4 })
      await expect(page.locator('.banner')).toHaveText(/TRACKING|PLACE A NEW BALL DOWN/)
      await expect(page.locator('.banner')).toHaveText('PLACE A NEW BALL DOWN', { timeout: 30_000 })

      await page.getByRole('button', { name: 'HOME RUN DERBY' }).click({ force: true, timeout: 90_000 })
      tracker.sendShot({ type: 'shot', sport: 'baseball', speedMph: 109, launchDeg: 29, sprayDeg: 1 })
      await expect(page.locator('.baseball-hud')).toContainText('109')
      await expect(page.locator('.baseball-hud')).toContainText('29.0')
      await expect(page.locator('.baseball-hud')).toContainText('447')
      await expect(page.locator('.callout')).toBeVisible({ timeout: 20_000 })
      await expect(page.locator('.baseball-hud .stat').filter({ hasText: 'OUTS' }).locator('strong')).toHaveText('1', { timeout: 20_000 })
      await expect(page.locator('.banner')).toHaveText('PLACE A NEW BALL DOWN', { timeout: 20_000 })
    } finally {
      await tracker.stop()
    }
  })

  test('player swap, club select, and demo mode work', async ({ page }) => {
    await page.goto('/')
    await waitForGame(page)
    await expect(page.locator('.status-pills')).toContainText('DEMO MODE')

    await page.getByRole('button', { name: 'SWAP PLAYER' }).click({ force: true, timeout: 90_000 })
    await expect(page.locator('.player-chip')).toContainText('PLAYER 2')

    await page.locator('.club-row').getByRole('button', { name: '7I' }).click({ force: true, timeout: 90_000 })
    await expect(page.locator('.club-row').getByRole('button', { name: '7I' })).toHaveClass(/active/)

    await page.getByRole('button', { name: 'FIRE SHOT' }).click({ force: true, timeout: 90_000 })
    await expect(page.locator('.banner')).toHaveText('TRACKING')
    await expect(page.locator('.golf-hud strong').first()).not.toHaveText('--')
  })
})
