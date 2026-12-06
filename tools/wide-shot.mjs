// Shoot the whole map, zoomed well out: node wide-shot.mjs <url> <outDir> <name> [zoomOutSteps]
// The camera is clamped to the map, so panning cannot reach the open ocean east of the
// sheet; zooming out is the only way to see the far-right Atlantic clouds.
import { chromium } from 'playwright'
import fs from 'fs'
const [,, url, out, name, steps = '4'] = process.argv
fs.mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] })
const errors = [], failed = []
const page = await browser.newPage({ viewport: { width: 1200, height: 750 } })
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message.slice(0, 200)))
page.on('requestfailed', r => failed.push(r.url().slice(0, 90)))
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForTimeout(13000)
await page.evaluate((k) => {
  const el = document.querySelector('canvas')
  for (let i = 0; i < k; i++) el.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }))
}, +steps)
await page.waitForTimeout(6000)
const cdp = await page.context().newCDPSession(page)
const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' })
fs.writeFileSync(`${out}/${name}.png`, Buffer.from(data, 'base64'))
console.log('shot', name)
console.log('ERRORS', JSON.stringify([...new Set(errors)]), 'FAILED_REQUESTS', JSON.stringify([...new Set(failed)]))
await browser.close()
