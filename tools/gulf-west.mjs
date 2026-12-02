// Real Gulf coast for the region WEST of the owner's reference sheet.
// The owner's reference map is cropped at its left edge, so the Gulf coast that
// continues west (Alabama -> Mississippi -> Louisiana -> Texas) is not in it. We take
// that coast from Natural Earth (tools/reference/ne_50m_admin_1_states_provinces.geojson),
// project it with an Albers equal-area conic (fitted once, by least agreement, to the
// owner's own Gulf/Florida coast in landmask.png, see GA_FIT), shift it so it meets
// the owner's coast exactly at the sheet's west edge, and write
// tools/reference/gulf-west.json: a closed ring in sheet space (u<0 side only).
// Thirteen-colony outlines are NOT touched.
import fs from 'fs'
import path from 'path'
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const REF = path.join(ROOT, 'tools', 'reference')
const SW = 850, SH = 1990
const FIT = [3870.528, -395.904, 561.42, -576.229, -2608.64, 1361.378] // px = a*X+b*Y+c ; py = d*X+e*Y+f
const D = Math.PI / 180, P0 = 36 * D, P1 = 30 * D, P2 = 45 * D, L0 = -78 * D
const n = (Math.sin(P1) + Math.sin(P2)) / 2, C = Math.cos(P1) ** 2 + 2 * n * Math.sin(P1), r0 = Math.sqrt(C - 2 * n * Math.sin(P0)) / n
const alb = (lon, lat) => { const r = Math.sqrt(C - 2 * n * Math.sin(lat * D)) / n, t = n * (lon * D - L0); return [r * Math.sin(t), r0 - r * Math.cos(t)] }
const toPx = (lon, lat) => { const [X, Y] = alb(lon, lat); return [FIT[0] * X + FIT[1] * Y + FIT[2], FIT[3] * X + FIT[4] * Y + FIT[5]] }

const states = JSON.parse(fs.readFileSync(path.join(REF, 'ne_50m_admin_1_states_provinces.geojson'), 'utf8'))
const NAMES = ['Alabama', 'Mississippi', 'Louisiana', 'Texas', 'Arkansas', 'Tennessee', 'Oklahoma', 'Florida']
const rings = []
for (const f of states.features) {
  if (f.properties.admin !== 'United States of America' || !NAMES.includes(f.properties.name)) continue
  const ps = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  for (const p of ps) rings.push(p[0].map(([lo, la]) => toPx(lo, la)))
}
const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c } return c }
const land = (x, y) => rings.some((r) => inRing(x, y, r))
// Mask at the sheet's west edge: the owner's Gulf coast row at x=0 (last land row).
const SEAM_PY = 1683
// Scan columns westward from px x=0 for the southmost land contiguous with the north.
const cols = []
const STEP = 8
let xBrown = null
for (let x = 0; x > -2000; x -= STEP) {
  let y = 2300
  while (y > 1000 && !land(x, y)) y -= 0.5
  if (y <= 1000) { xBrown = x; break }
  cols.push([x, y])
}
const dy = SEAM_PY - cols[0][1]
console.error('seam coast py', cols[0][1], 'shift', dy.toFixed(1), 'columns', cols.length, 'Rio Grande x', xBrown)
const coast = cols.map(([x, y]) => [x / SW, (y + dy) / SH])
// smooth the scan (staircase) lightly
for (let p = 0; p < 3; p++) for (let i = 1; i < coast.length - 1; i++) coast[i] = [coast[i][0], (coast[i - 1][1] + 2 * coast[i][1] + coast[i + 1][1]) / 4]
const last = coast[coast.length - 1]
// Mexico's Gulf coast (modern geography, off the colonies' map): Rio Grande mouth -> Tampico -> off the grid.
const mex = [[last[0] - 0.02, last[1] + 0.03], [last[0] - 0.09, last[1] + 0.09], [last[0] - 0.12, last[1] + 0.20]]
const ring = [[0, 0], [0, coast[0][1]], ...coast, ...mex, [-1.0, 1.5], [-1.0, 0]]
const out = ring.map(([u, v]) => [+u.toFixed(5), +v.toFixed(5)])
fs.writeFileSync(path.join(REF, 'gulf-west.json'), JSON.stringify({ ring: out }))
console.log('gulf-west ring', out.length, 'points; coast u', coast[0][0].toFixed(3), '->', last[0].toFixed(3), 'v', coast[0][1].toFixed(4), '->', last[1].toFixed(4))
