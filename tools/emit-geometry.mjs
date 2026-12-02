// Emit the game-ready geometry: game/src/mapGeometry.ts + game/public/landmask.png
import { chromium } from 'playwright'
import fs from 'fs'
const DIR = '/tmp/extract'
const REPO = '/data/games/1776TheRoadToIndependence-3D'
const geo = JSON.parse(fs.readFileSync(`${DIR}/geometry.json`, 'utf8'))
const land = JSON.parse(fs.readFileSync(`${DIR}/land-projected.json`, 'utf8'))

const ASPECT = 1.376
const MAP_W = 550, MAP_D = 400
// Appalachian crest, as lon/lat, projected into the same sheet
const D = Math.PI / 180
const PHI0 = 36 * D, PHI1 = 30 * D, PHI2 = 45 * D, LON0 = -78 * D
const m = p => Math.cos(p) / Math.sqrt(1 - Math.sin(PHI0) * Math.sin(PHI0))
const n = (m(PHI1) + m(PHI2)) / 2, rho0 = m(PHI0) / n
function project(lon, lat) {
  const p = lat * D, l = lon * D, r = m(p) / n, th = n * (l - LON0)
  return [r * Math.sin(th), rho0 - r * Math.cos(th)]
}
// sheet bounds, recomputed the same way project.mjs does
let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
for (const c of geo.colonies) for (const poly of c.polygons) for (const [u, v] of poly) {
  // convert back? easier: recompute from capitals + colony extents using u,v only is not possible.
}
const RIDGE_LL = [
  [-70.5, 47.6], [-71.4, 46.3], [-72.2, 45.2], [-72.9, 44.2], [-73.5, 43.2],
  [-74.4, 42.3], [-75.4, 41.4], [-76.4, 40.4], [-77.3, 39.5], [-78.3, 38.6],
  [-79.4, 37.8], [-80.4, 36.9], [-81.4, 36.0], [-82.4, 35.1], [-83.4, 34.2],
  [-84.4, 33.3], [-85.4, 32.4],
]
// project ridge into sheet space using the same affine as toU: rebuild bounds from geometry.json's capital anchors
// (geometry.json was produced with sx0/sx1/sy0/sy1; derive them back from two known points)
const SX = { x0: 0, x1: 0, y0: 0, y1: 0 }
{
  // recover the transform: capitalXY = toU(project(cap)); solve with two sample caps
  const CAPS = { 'New Hampshire': [-70.76, 43.07], 'Georgia': [-81.09, 32.08] }
  const a = geo.colonies.find(c => c.name === 'New Hampshire').capitalXY
  const b = geo.colonies.find(c => c.name === 'Georgia').capitalXY
  const pa = project(...CAPS['New Hampshire']), pb = project(...CAPS['Georgia'])
  const sx = (pa[0] - pb[0]) / (a[0] - b[0]), sy = (pb[1] - pa[1]) / (a[1] - b[1])
  SX.x0 = pa[0] - (a[0] - 0) * sx
  SX.y0 = pa[1] - (a[1] - 0) * sy
  SX.sx = sx; SX.sy = sy
}
const toU = ([x, y]) => [(x - SX.x0) / SX.sx, 1 - (y - SX.y0) / SX.sy]
const ridge = RIDGE_LL.map(([lon, lat]) => toU(project(lon, lat)).map(v => +v.toFixed(5)))

// --- TypeScript data file --------------------------------------------------
const ts = `// Generated from Natural Earth 50m data (public domain) - see tools/extract-map.mjs.
// Sheet space: u = 0..1 west->east, v = 0..1 north->south. The land mask texture
// (public/landmask.png) uses the same space: white = land, black = water.

export interface ColonyOutline {
  name: string
  group: 'newEngland' | 'middle' | 'southern'
  /** closed outline(s) in sheet space */
  polygons: [number, number][][]
  /** the colony's capital in 1776 */
  capital: { name: string; u: number; v: number }
}

export interface WaterBody {
  name: string
  points: [number, number][]
}

export const MAP_ASPECT = ${ASPECT.toFixed(4)}
export const MAP_W = ${MAP_W}
export const MAP_D = ${MAP_D}

export const COLONIES: ColonyOutline[] = ${JSON.stringify(geo.colonies.map(c => ({
  name: c.name, group: c.group, polygons: c.polygons, capital: { name: c.capital, u: c.capitalXY[0], v: c.capitalXY[1] },
})), null, 2)}

export const LAKES: WaterBody[] = ${JSON.stringify(geo.lakes.map(l => ({ name: l.name, points: l.points })), null, 2)}

/** The Appalachian crest, west of the colonies, running from Quebec to Alabama. */
export const RIDGE: [number, number][] = ${JSON.stringify(ridge, null, 2)}
`
fs.mkdirSync(`${REPO}/game/src`, { recursive: true })
fs.writeFileSync(`${REPO}/game/src/mapGeometry.ts`, ts)
console.log('wrote game/src/mapGeometry.ts', ts.length, 'bytes')

// --- land mask PNG ---------------------------------------------------------
const browser = await chromium.launch({ args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.setContent('<canvas id="c"></canvas>')
const mask = await page.evaluate(({ land, geo, W }) => {
  const H = Math.round(W / 1.376)
  const c = document.getElementById('c'); c.width = W; c.height = H
  const ctx = c.getContext('2d')
  const P = (u, v) => [u * W, v * H]
  const path = (pts) => { ctx.beginPath(); pts.forEach(([u, v], i) => { const [x, y] = P(u, v); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y) }); ctx.closePath() }
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#fff'
  for (const ring of land) { path(ring); ctx.fill() }
  ctx.globalCompositeOperation = 'destination-out'
  for (const l of geo.lakes) { path(l.points); ctx.fill() }
  ctx.globalCompositeOperation = 'source-over'
  return c.toDataURL('image/png')
}, { land, geo, W: 1024 })
fs.mkdirSync(`${REPO}/game/public`, { recursive: true })
fs.writeFileSync(`${REPO}/game/public/landmask.png`, Buffer.from(mask.split(',')[1], 'base64'))
console.log('wrote game/public/landmask.png', fs.statSync(`${REPO}/game/public/landmask.png`).size, 'bytes')
await browser.close()
