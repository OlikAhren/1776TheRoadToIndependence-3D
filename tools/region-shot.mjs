// Shoot arbitrary regions: node region-shot.mjs <url> <outDir> <name:u:v:zoom> ...
import { chromium } from 'playwright'
import fs from 'fs'
const [,, url, out, ...specs] = process.argv
fs.mkdirSync(out, { recursive: true })
const FOV = 44, ALPHA = (42 * Math.PI) / 180, FOVr = FOV * Math.PI / 360
const BAND_N = Math.sin(ALPHA) / Math.tan(ALPHA - FOVr) - Math.cos(ALPHA)
const BAND_S = Math.cos(ALPHA) - Math.sin(ALPHA) / Math.tan(ALPHA + FOVr)
const MAP_W = 310, MAP_D = 726
const PA = [0.5833030873555654, 0.4279657219865631]
const H = 750
const worldPerPx = (dist) => (2 * dist * Math.tan((FOV / 2) * Math.PI / 180)) / H * 0.9
const toWorld = (u, v) => [(u - 0.5) * MAP_W, (v - 0.5) * MAP_D]
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] })
const errors = [], failed = []
let page
async function fresh() {
  if (page) await page.close()
  page = await browser.newPage({ viewport: { width: 1200, height: 750 } })
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message.slice(0, 200)))
  page.on('requestfailed', r => failed.push(r.url().slice(0, 90)))
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForTimeout(13000)
}
async function panWorld(dxW, dzW) {
  const dist = 180 / (BAND_N + BAND_S)
  const wpp = worldPerPx(dist)
  let needX = -dxW / wpp, needY = -dzW / wpp
  const el = await page.$('canvas')
  const box = await el.boundingBox()
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2
  while (Math.abs(needX) > 1 || Math.abs(needY) > 1) {
    const sx = Math.max(-350, Math.min(350, needX)), sy = Math.max(-350, Math.min(350, needY))
    await page.mouse.move(cx, cy); await page.mouse.down()
    for (let i = 1; i <= 16; i++) await page.mouse.move(cx + (sx * i) / 16, cy + (sy * i) / 16)
    await page.mouse.up(); await page.waitForTimeout(350)
    needX -= sx; needY -= sy
  }
  await page.waitForTimeout(1200)
}
async function zoom(n) {
  await page.evaluate((k) => {
    const el = document.querySelector('canvas')
    for (let i = 0; i < k; i++) el.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }))
  }, n)
  await page.waitForTimeout(2200)
}
for (const spec of specs) {
  const [name, u, v, z] = spec.split(':')
  await fresh()
  const [tx, tz] = toWorld(+u, +v)
  const [px, pz] = toWorld(PA[0], PA[1])
  await panWorld(tx - px, tz - pz)
  if (+z) await zoom(+z)
  const cdp = await page.context().newCDPSession(page)
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' })
  fs.writeFileSync(`${out}/${name}.png`, Buffer.from(data, 'base64'))
  await cdp.detach()
  console.log('shot', name)
}
console.log('ERRORS', JSON.stringify([...new Set(errors)]), 'FAILED_REQUESTS', JSON.stringify([...new Set(failed)]))
await browser.close()
