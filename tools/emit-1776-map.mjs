// Build game/src/mapGeometry.ts from the owner's 1776-era reference map.
//
// Input : tools/reference/1776-colonies.json  (colony outlines traced from the
//         owner's BetterMap3.jpg) and tools/reference/landmask.png
// Output: game/src/mapGeometry.ts + game/public/landmask.png
//
// The reference map is the authority for shape: the sheet space is simply the
// cropped reference image, so every outline, the coastline, the lakes and the
// northern shore all agree with each other by construction.
import fs from 'fs'
import path from 'path'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const REF = path.join(ROOT, 'tools', 'reference')
const polygons = JSON.parse(fs.readFileSync(path.join(REF, '1776-colonies.json'), 'utf8'))
// Hand-measured overrides for colonies whose traced outline cannot be recovered
// from the owner's map (see tools/reference/ne-overrides.json for the measurements).
const overrides = JSON.parse(fs.readFileSync(path.join(REF, 'ne-overrides.json'), 'utf8'))
for (const col of polygons.colonies) {
  const ring = overrides[col.name]
  if (ring) col.points = ring
}
const statesRaw = fs.readFileSync(path.join(REF, 'ne_50m_admin_1_states_provinces.geojson'), 'utf8')

const CROP = polygons.crop || [0, 0, 850, 1700]
const CW = CROP[2] - CROP[0], CH = CROP[3] - CROP[1]
const MAP_W = 310                       // world units; MAP_D follows the crop's aspect
const MAP_D = Math.round(MAP_W * (CH / CW))

const GROUP = {
  'New Hampshire': 'newEngland', 'Massachusetts': 'newEngland', 'Rhode Island': 'newEngland',
  'Connecticut': 'newEngland', 'New York': 'middle', 'Pennsylvania': 'middle',
  'New Jersey': 'middle', 'Delaware': 'middle', 'Maryland': 'southern', 'Virginia': 'southern',
  'North Carolina': 'southern', 'South Carolina': 'southern', 'Georgia': 'southern',
}
// The 1776 seat of each colony's government.
const CAPITALS = {
  'New Hampshire': ['Portsmouth', -70.76, 43.07], 'Massachusetts': ['Boston', -71.06, 42.36],
  'Rhode Island': ['Providence', -71.41, 41.82], 'Connecticut': ['New Haven', -72.95, 41.31],
  'New York': ['New York', -74.01, 40.71], 'Pennsylvania': ['Philadelphia', -75.17, 39.95],
  'New Jersey': ['Perth Amboy', -74.27, 40.50], 'Delaware': ['New Castle', -75.57, 39.66],
  'Maryland': ['Annapolis', -76.49, 38.98], 'Virginia': ['Williamsburg', -76.69, 37.57],
  'North Carolina': ['New Bern', -77.08, 35.11], 'South Carolina': ['Charleston', -79.93, 32.78],
  'Georgia': ['Savannah', -81.09, 32.08],
}

// --- geographic centroids of the matching states, for fitting the sheet -----
const states = JSON.parse(statesRaw)
function stateCentroid(name) {
  const f = states.features.find((x) => x.properties.name === name)
  if (!f) return null
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  let sx = 0, sy = 0, sw = 0
  for (const poly of polys) {
    const ring = poly[0]
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x1, y1] = ring[j], [x2, y2] = ring[i]
      const cross = x1 * y2 - x2 * y1
      sx += (x1 + x2) * cross; sy += (y1 + y2) * cross; sw += cross
    }
  }
  return [sx / (3 * sw), sy / (3 * sw)]
}
function polyCentroidPx(points) {
  let a = 0, cx = 0, cy = 0
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const cross = points[j][0] * points[i][1] - points[i][0] * points[j][1]
    a += cross; cx += (points[j][0] + points[i][0]) * cross; cy += (points[j][1] + points[i][1]) * cross
  }
  a *= 0.5
  return [cx / (6 * a), cy / (6 * a)]
}
// Least squares: px = a*lon + b*lat + c ; py = d*lon + e*lat + f
function fit(rows, targetIndex) {
  const n = rows.length
  const X = rows.map((r) => [r[0], r[1], 1])
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0]
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) { let s = 0; for (let k = 0; k < n; k++) s += X[k][i] * X[k][j]; A[i][j] = s }
    let s = 0; for (let k = 0; k < n; k++) s += X[k][i] * rows[k][targetIndex]; b[i] = s
  }
  // gaussian elimination
  for (let i = 0; i < 3; i++) {
    let piv = i
    for (let r = i + 1; r < 3; r++) if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r
    ;[A[i], A[piv]] = [A[piv], A[i]]; [b[i], b[piv]] = [b[piv], b[i]]
    for (let r = i + 1; r < 3; r++) {
      const f = A[r][i] / A[i][i]
      for (let c = i; c < 3; c++) A[r][c] -= f * A[i][c]
      b[r] -= f * b[i]
    }
  }
  const x = [0, 0, 0]
  for (let i = 2; i >= 0; i--) {
    let s = b[i]
    for (let j = i + 1; j < 3; j++) s -= A[i][j] * x[j]
    x[i] = s / A[i][i]
  }
  return x
}
const fitRows = []
for (const col of polygons.colonies) {
  const sc = stateCentroid(col.name)
  if (!sc || !col.points) continue
  const pc = polyCentroidPx(col.points)
  fitRows.push([sc[0], sc[1], pc[0], pc[1]])
}
const fx = fit(fitRows, 2), fy = fit(fitRows, 3)
const apply = (co, lon, lat) => [co[0] * lon + co[1] * lat + co[2]]

const toSheet = ([px, py]) => [+(px / CW).toFixed(5), +(py / CH).toFixed(5)]

// A capital's place is not the state's centroid, so instead of fitting a
// projection we carry the capital's RELATIVE position inside the modern state
// over to the 1776 outline. Philadelphia sits on the south-east corner of
// Pennsylvania, Savannah on Georgia's south-east coast, and so on.
function stateBox(name) {
  const f = states.features.find((x) => x.properties.name === name)
  if (!f) return null
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const poly of polys) for (const [lon, lat] of poly[0]) {
    if (lon < x0) x0 = lon; if (lon > x1) x1 = lon
    if (lat < y0) y0 = lat; if (lat > y1) y1 = lat
  }
  return { x0, x1, y0, y1 }
}
function pointInPoly(pt, poly) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) c = !c
  }
  return c
}
// A crack that was not quite closed can leave a large jump in the traced
// outline, and the game then draws the border with a gap in it. Bridge jumps
// this big with a straight connection. (Normal outline edges are long but
// well under this: the threshold is a safety net, not a resampler.)
// Distances here are in reference pixels.
function closeJumps(points, maxJump = 60) {
  const out = []
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length]
    out.push(a)
    const d = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (d > maxJump) {
      const steps = Math.ceil(d / 8)
      for (let k = 1; k < steps; k++) {
        out.push([a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps])
      }
    }
  }
  return out
}

// --- outline clean-up -------------------------------------------------------
// The traced outlines follow the pixel edge of the owner's ink strokes, so a
// hand-drawn straight border comes back as a staircase with a pixel of noise on
// it. Simplify the ring (Ramer-Douglas-Peucker) so a straight stroke becomes a
// straight line, then round the corners slightly (Chaikin). The owner's map is
// drawn with clean straight borders and soft corners, and the game draws those
// borders as ink ribbons, so this is what makes the ink read as drawn rather
// than traced.
function rdp(pts, eps) {
  if (pts.length < 3) return pts
  const keep = new Uint8Array(pts.length)
  keep[0] = keep[pts.length - 1] = 1
  const stack = [[0, pts.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()
    const [ax, ay] = pts[a], [bx, by] = pts[b]
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy)
    let max = 0, idx = -1
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i]
      const dist = len < 1e-9 ? Math.hypot(px - ax, py - ay) : Math.abs((px - ax) * dy - (py - ay) * dx) / len
      if (dist > max) { max = dist; idx = i }
    }
    if (max > eps && idx > 0) { keep[idx] = 1; stack.push([a, idx]); stack.push([idx, b]) }
  }
  return pts.filter((_, i) => keep[i])
}
function chaikin(pts, rounds) {
  let p = pts
  for (let r = 0; r < rounds; r++) {
    const q = []
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length]
      q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25])
      q.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75])
    }
    p = q
  }
  return p
}
const RDP_EPS = 2.2   // reference pixels: bigger than the stroke noise, smaller than a real bend
const cleanRing = (pts) => chaikin(rdp(pts, RDP_EPS), 1)

const colonies = polygons.colonies.filter((c) => c.points).map((c) => {
  const cap = CAPITALS[c.name]
  let capPx = null
  if (cap) {
    const box = stateBox(c.name)
    let px0 = Infinity, px1 = -Infinity, py0 = Infinity, py1 = -Infinity
    for (const [x, y] of c.points) {
      if (x < px0) px0 = x; if (x > px1) px1 = x
      if (y < py0) py0 = y; if (y > py1) py1 = y
    }
    const nx = box ? (cap[1] - box.x0) / (box.x1 - box.x0) : 0.5
    const ny = box ? (cap[2] - box.y0) / (box.y1 - box.y0) : 0.5
    capPx = [px0 + nx * (px1 - px0), py0 + ny * (py1 - py0)]
    // If that lands outside the 1776 outline, walk it back toward the centre.
    let cx = 0, cy = 0
    for (const [x, y] of c.points) { cx += x; cy += y }
    cx /= c.points.length; cy /= c.points.length
    for (let t = 0; t < 60 && !pointInPoly(capPx, c.points); t++) {
      capPx = [capPx[0] + (cx - capPx[0]) * 0.08, capPx[1] + (cy - capPx[1]) * 0.08]
    }
    // If it still is not inside (a very small colony, like Rhode Island's
    // wedge), put the seat of government at the deepest interior point
    // instead - the point furthest from every edge.
    if (!pointInPoly(capPx, c.points)) {
      let px0 = Infinity, px1 = -Infinity, py0 = Infinity, py1 = -Infinity
      for (const [x, y] of c.points) {
        if (x < px0) px0 = x; if (x > px1) px1 = x
        if (y < py0) py0 = y; if (y > py1) py1 = y
      }
      let best = null, bestD = -1
      for (let gy = py0; gy <= py1; gy += 0.5) {
        for (let gx = px0; gx <= px1; gx += 0.5) {
          if (!pointInPoly([gx, gy], c.points)) continue
          let d = Infinity
          for (const [ex, ey] of c.points) d = Math.min(d, Math.hypot(gx - ex, gy - ey))
          if (d > bestD) { bestD = d; best = [gx, gy] }
        }
      }
      if (best) capPx = best
    }
  }
  const ring = closeJumps(cleanRing(c.points))
  return {
    name: c.name,
    group: GROUP[c.name],
    polygons: [ring.map(([x, y]) => [+(x / CW).toFixed(5), +(y / CH).toFixed(5)])],
    capital: cap ? { name: cap[0], u: capPx[0] / CW, v: capPx[1] / CH } : null,
  }
})

// The Appalachian crest, traced in the reference map's own pixels so it sits
// west of the colonies exactly as drawn. It runs from Quebec down past Georgia.
const RIDGE_PX = [
  [560, 430], [535, 520], [495, 610], [455, 690], [405, 760], [345, 830],
  [300, 900], [275, 980], [258, 1060], [235, 1150], [208, 1250], [178, 1350],
  [152, 1450], [136, 1550], [130, 1650],
]
const ridge = RIDGE_PX.map(([x, y]) => toSheet([x, y]))

// "British Territory" runs bottom-to-top (rotated 90 deg CCW) down the Carolinas, just WEST of
// the Appalachian crest. Anchor in reference pixels; BRIT_LEN is the text length in world units
// (it was 65.6 when horizontal in the far north).
//
// The crest drifts WEST as it runs south, and the peaks march 0.06-0.10 sheet units either side
// of it, so a long vertical label placed anywhere near the crest crosses the peaks near its
// southern end. This anchor sits ~6 world units clear of the outermost peak row across the whole
// span of the text, and is still within the camera's pan limit (u >= 0.044).
const BRIT_PX = [44, 1155]
const BRIT_LEN = 104

// The Gulf coast WEST of the sheet (tools/gulf-west.mjs, from Natural Earth). Closed ring in sheet
// space; terrain.ts treats the part with u < 0 as land only inside this ring.
const GULF_WEST = JSON.parse(fs.readFileSync(path.join(REF, 'gulf-west.json'), 'utf8')).ring

const ts = `// GENERATED FILE - do not edit by hand.
// Source: the owner's 1776-era reference map, traced by tools/emit-1776-map.mjs.
// Sheet space: u = 0..1 west->east, v = 0..1 north->south, matching
// public/landmask.png (white = land, black = water).

export interface ColonyOutline {
  name: string
  group: 'newEngland' | 'middle' | 'southern'
  /** closed outline in sheet space */
  polygons: [number, number][][]
  /** the colony's seat of government in 1776 */
  capital: { name: string; u: number; v: number }
}

export const MAP_W = ${MAP_W}
export const MAP_D = ${MAP_D}

/** The thirteen colonies, north to south. */
export const COLONIES: ColonyOutline[] = ${JSON.stringify(colonies)}

/** The Appalachian crest, west of the colonies, Quebec down past Georgia. */
export const RIDGE: [number, number][] = ${JSON.stringify(ridge)}

/** Where the big faded labels sit, in sheet space. */
export const BRITISH_TERRITORY_LABEL = { u: ${(BRIT_PX[0] / CW).toFixed(5)}, v: ${(BRIT_PX[1] / CH).toFixed(5)}, width: ${BRIT_LEN.toFixed(1)} }
/** Land west of the sheet (u < 0): closed ring, sheet space, from the real US Gulf coast. */
export const GULF_WEST_RING: [number, number][] = ${JSON.stringify(GULF_WEST)}
export const ATLANTIC_LABEL = { u: ${(660 / CW).toFixed(5)}, v: ${(1180 / CH).toFixed(5)}, width: ${(210 / CW * MAP_W).toFixed(1)} }
`
fs.writeFileSync(path.join(ROOT, 'game', 'src', 'mapGeometry.ts'), ts)
fs.mkdirSync(path.join(ROOT, 'game', 'public'), { recursive: true })
fs.copyFileSync(path.join(REF, 'landmask.png'), path.join(ROOT, 'game', 'public', 'landmask.png'))
console.log('wrote game/src/mapGeometry.ts', ts.length, 'bytes')
console.log('wrote game/public/landmask.png')
console.log('capitals:')
for (const c of colonies) console.log('  ', c.name.padEnd(15), c.capital.name.padEnd(12), c.capital.u.toFixed(3), c.capital.v.toFixed(3))
