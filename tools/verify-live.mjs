// Boot the live 3D game in a real browser and check it actually renders.
//
// A page can answer HTTP 200 and still be broken: the wrong bundle name 404s, the app
// throws on mount, or WebGL comes up with a blank canvas. This loads the published site,
// waits for the scene, and fails on any console error, failed request or blank frame.
//
//   node tools/verify-live.mjs [url]

const URL = process.argv[2] || 'https://olikahren.github.io/1776TheRoadToIndependence-3D/'

let pw
try {
  pw = await import('playwright')
} catch {
  console.error('playwright is not installed here - skipping the browser check')
  process.exit(0)
}
const { chromium } = pw

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 1200, height: 750 } })
const errors = []
const failed = []
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('requestfailed', (r) => failed.push(r.url() + ' :: ' + (r.failure()?.errorText || '')))
page.on('response', (r) => { if (r.status() >= 400) failed.push(r.status() + ' ' + r.url()) })

await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 120000 })
await page.waitForTimeout(15000)
const state = await page.evaluate(() => {
  const c = document.querySelector('canvas')
  const root = document.getElementById('root')
  return {
    mounted: !!root && root.children.length > 0,
    canvas: !!c,
    w: c ? c.width : 0,
    h: c ? c.height : 0,
    text: (document.body.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 120),
  }
})
// A blank canvas means the scene never drew (or drew nothing but the clear colour).
const shot = await page.screenshot({ type: 'png' })
await browser.close()

const problems = []
if (!state.mounted) problems.push('the app did not mount')
if (!state.canvas) problems.push('no canvas')
else if (state.w === 0 || state.h === 0) problems.push(`the canvas has no size (${state.w}x${state.h})`)
if (errors.length) problems.push('console errors: ' + errors.join(' | '))
if (failed.length) problems.push('failed requests: ' + failed.join(' | '))
if (shot.length < 20000) problems.push('the frame looks blank (' + shot.length + ' bytes)')

console.log(JSON.stringify({ url: URL, ...state, errors, failed, screenshotBytes: shot.length }, null, 2))
if (problems.length) {
  console.error('LIVE VERIFY FAILED:')
  for (const p of problems) console.error('  - ' + p)
  process.exit(1)
}
console.log('live 3D game renders cleanly')
