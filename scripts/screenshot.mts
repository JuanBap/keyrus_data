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
  // Unique to the FINISHED state — the section subtitle also says "executive
  // summary", which made a text= wait resolve during loading. Lesson learned.
  await page.waitForSelector('text=Questions for the kickoff', { timeout: 120_000 })
  await page.waitForSelector('text=cards selected by Claude', { timeout: 60_000 })
  await page.waitForTimeout(1000)
} else {
  console.log('No API key detected — capturing the deterministic view.')
}

mkdirSync('docs', { recursive: true })
await page.screenshot({ path: 'docs/screenshot.png', fullPage: true })
console.log('saved docs/screenshot.png')
await browser.close()
