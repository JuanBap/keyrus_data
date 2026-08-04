/**
 * Reproducible README screenshot: loads the app, uploads the sample, generates
 * the AI briefing (needs a key in .env.local or ANTHROPIC_API_KEY), captures
 * the full assessment.
 *
 *   npx tsx scripts/screenshot.mts        (dev server must be running on :5173)
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
await page.goto('http://localhost:5173', { waitUntil: 'networkidle' })

await page.setInputFiles('input[type=file]', 'data/lakeside_orders_sample.csv')
await page.waitForSelector('text=Data quality', { timeout: 15_000 })

const generate = page.getByRole('button', { name: /Generate briefing/i })
if (await generate.count()) {
  console.log('Generating AI briefing for the screenshot (takes ~30s)…')
  await generate.click()
  // Unique to the FINISHED state — an earlier version waited on text that also
  // appeared in the section subtitle and captured mid-loading. Lesson learned.
  await page.waitForSelector('text=Your data, in short', { timeout: 120_000 })
  await page.waitForSelector('text=cards selected by Claude', { timeout: 60_000 })
  await page.waitForTimeout(1000)
} else {
  console.log('No API key detected — capturing the deterministic view.')
}

mkdirSync('docs', { recursive: true })
await page.screenshot({ path: 'docs/screenshot.png', fullPage: true })

// Gallery shots for the README
await page.evaluate(() => window.scrollTo(0, 0))
await page.waitForTimeout(300)
await page.screenshot({ path: 'docs/shot-hero.png' }) // header + score, viewport-sized

await page.locator('section:has(h2:text("Dashboard"))').first().screenshot({ path: 'docs/shot-dashboard.png' })
await page.locator('section:has(h2:text("AI briefing"))').first().screenshot({ path: 'docs/shot-briefing.png' })

await page.getByRole('button', { name: /How it works/i }).click()
await page.waitForSelector('text=The architecture, in one doodle')
await page.waitForTimeout(300)
await page.locator('[role="dialog"]').screenshot({ path: 'docs/shot-how-it-works.png' })

console.log('saved docs/screenshot.png + 4 gallery shots')
await browser.close()
