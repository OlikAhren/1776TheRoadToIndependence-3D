import fs from 'fs'
const DIR = '/tmp/extract'
const states = JSON.parse(fs.readFileSync(`${DIR}/ne_50m_admin_1_states_provinces.geojson`, 'utf8'))
const lakesG = JSON.parse(fs.readFileSync(`${DIR}/ne_50m_lakes.geojson`, 'utf8'))
const landG = JSON.parse(fs.readFileSync(`${DIR}/ne_50m_land.geojson`, 'utf8'))

// --- Albers equal-area conic, centred on the eastern seaboard --------------
const D = Math.PI / 180
const PHI0 = 36 * D, PHI1 = 30 * D, PHI2 = 45 * D, LON0 = -78 * D
const q = p => (1 - Math.sin(p)) / (2 * Math.sin(PHI0) + Math.sin(PHI1) + Math.sin(PHI2)) * (Math.sin(PHI0) + 2 * Math.sin(PHI1) + Math.sin(PHI2))
const m = p => Math.cos(p) / Math.sqrt(1 - Math.sin(PHI0) * Math.sin(PHI0))
const n = (m(PHI1) + m(PHI2)) / 2
const rho0 = m(PHI0) / n
function project(lon, lat) {
  const p = lat * D, l = lon * D
  const r = m(p) / n
  const theta = n * (l - LON0)
  return [r * Math.sin(theta), rho0 - r * Math.cos(theta)]
}

const STATE_KEYS = {
  'New Hampshire': ['New Hampshire'], 'Massachusetts': ['Massachusetts'], 'Rhode Island': ['Rhode Island'],
  'Connecticut': ['Connecticut'], 'New York': ['New York'], 'Pennsylvania': ['Pennsylvania'],
  'New Jersey': ['New Jersey'], 'Delaware': ['Delaware'], 'Maryland': ['Maryland'],
  'Virginia': ['Virginia'], 'North Carolina': ['North Carolina'], 'South Carolina': ['South Carolina'],
  'Georgia': ['Georgia'],
}
const GROUP = {
  'New Hampshire': 'newEngland', 'Massachusetts': 'newEngland', 'Rhode Island': 'newEngland', 'Connecticut': 'newEngland',
  'New York': 'middle', 'Pennsylvania': 'middle', 'New Jersey': 'middle', 'Delaware': 'middle',
  'Maryland': 'southern', 'Virginia': 'southern', 'North Carolina': 'southern', 'South Carolina': 'southern', 'Georgia': 'southern',
}
const CAPITALS = {
  'New Hampshire': [-70.76, 43.07, 'Portsmouth'], 'Massachusetts': [-71.06, 42.36, 'Boston'],
  'Rhode Island': [-71.41, 41.82, 'Providence'], 'Connecticut': [-72.95, 41.31, 'New Haven'],
  'New York': [-74.01, 40.71, 'New York'], 'Pennsylvania': [-75.17, 39.95, 'Philadelphia'],
  'New Jersey': [-74.27, 40.50, 'Perth Amboy'], 'Delaware': [-75.57, 39.66, 'New Castle'],
  'Maryland': [-76.49, 38.98, 'Annapolis'], 'Virginia': [-76.69, 37.57, 'Williamsburg'],
  'North Carolina': [-77.08, 35.11, 'New Bern'], 'South Carolina': [-79.93, 32.78, 'Charleston'],
  'Georgia': [-81.09, 32.08, 'Savannah'],
}

// collect rings for a state
function ringsFor(feature) {
  const g = feature.geometry
  if (g.type === 'Polygon') return [g.coordinates]
  if (g.type === 'MultiPolygon') return g.coordinates
  return []
}
const byName = {}
for (const f of states.features) {
  const name = f.properties.name || f.properties.NAME || f.properties.admin
  if (!name) continue
  byName[name] = f
}
const colonyRings = {}
for (const [colony, keys] of Object.entries(STATE_KEYS)) {
  const rings = []
  for (const k of keys) {
    const f = byName[k]
    if (!f) { console.log('  MISSING STATE', k); continue }
    for (const poly of ringsFor(f)) {
      const outer = poly[0].map(([lon, lat]) => project(lon, lat))
      if (outer.length > 2) rings.push(outer)
    }
  }
  colonyRings[colony] = rings
}
// lakes of interest
const WANT_LAKES = ['Lake Superior', 'Lake Michigan', 'Lake Huron', 'Lake Erie', 'Lake Ontario', 'Champlain']
const lakeRings = []
for (const f of lakesG.features) {
  const nme = f.properties.name || f.properties.name_en || f.properties.Name || ''
  if (!WANT_LAKES.some(w => String(nme).includes(w))) continue
  for (const poly of ringsFor(f)) {
    const outer = poly[0].map(([lon, lat]) => project(lon, lat))
    if (outer.length > 2) lakeRings.push({ name: nme, points: outer })
  }
}
const landRings = []
for (const f of landG.features) for (const poly of ringsFor(f)) {
  const outer = poly[0].map(([lon, lat]) => project(lon, lat))
  if (outer.length > 2) landRings.push(outer)
}

// --- bounding box of the 13 colonies -------------------------------------
let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
for (const rings of Object.values(colonyRings)) for (const r of rings) for (const [x, y] of r) {
  if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
}
console.log('colonies bbox (projected):', x0.toFixed(4), y0.toFixed(4), '..', x1.toFixed(4), y1.toFixed(4))
console.log('lakes bbox (projected):', (() => { let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity; for (const l of lakeRings) for (const [x,y] of l.points){ if(x<a)a=x; if(x>b)b=x; if(y<c)c=y; if(y>d)d=y } return [a,c,b,d].map(v=>v.toFixed(4)).join(' ') })())

// --- sheet: colonies + lakes + British territory + Atlantic ----------------
// margins are fractions of the colony+lake box
let lx0 = Infinity, lx1 = -Infinity, ly0 = Infinity, ly1 = -Infinity
for (const l of lakeRings) for (const [x, y] of l.points) {
  if (x < lx0) lx0 = x; if (x > lx1) lx1 = x; if (y < ly0) ly0 = y; if (y > ly1) ly1 = y
}
const bx0 = Math.min(x0, lx0), bx1 = Math.max(x1, lx1), by0 = Math.min(y0, ly0), by1 = Math.max(y1, ly1)
const BW = bx1 - bx0, BH = by1 - by0
const sx0 = bx0 - BW * 0.16, sx1 = bx1 + BW * 0.10
const sy0 = by0 - BH * 0.05, sy1 = by1 + BH * 0.08
// v grows southward, matching image-style coordinates
const toU = ([x, y]) => [(x - sx0) / (sx1 - sx0), (sy1 - y) / (sy1 - sy0)]

// Douglas-Peucker
function rdp(pts, eps) {
  if (pts.length < 3) return pts
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1
  const stack = [[0, pts.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()
    let max = 0, idx = -1
    const [ax, ay] = pts[a], [bx, by] = pts[b]
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy)
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i]
      const dist = len < 1e-12 ? Math.hypot(px - ax, py - ay) : Math.abs((px - ax) * dy - (py - ay) * dx) / len
      if (dist > max) { max = dist; idx = i }
    }
    if (max > eps && idx > 0) { keep[idx] = 1; stack.push([a, idx]); stack.push([idx, b]) }
  }
  return pts.filter((_, i) => keep[i])
}
const EPS = 0.0007   // in sheet units
const out = { sheet: { u0: 0, u1: 1, v0: 0, v1: 1 }, colonies: [], lakes: [] }
for (const [name, rings] of Object.entries(colonyRings)) {
  const polys = rings.map(r => {
    const uu = r.map(toU)
    const simp = rdp(uu, EPS)
    if (name === 'New York') console.log('DEBUG NY ring len', r.length, 'mapped', uu.length, 'simplified', simp.length, 'first', JSON.stringify(uu[0]), 'mid', JSON.stringify(uu[26]))
    return simp.map(([u, v]) => [+u.toFixed(5), +v.toFixed(5)])
  })
  const cap = CAPITALS[name]
  out.colonies.push({ name, group: GROUP[name], capital: cap ? cap[2] : null,
    capitalXY: cap ? toU(project(cap[0], cap[1])).map(n => +n.toFixed(5)) : null, polygons: polys })
}
for (const l of lakeRings) out.lakes.push({ name: l.name, points: rdp(l.points.map(toU), EPS).map(([u, v]) => [+u.toFixed(5), +v.toFixed(5)]) })
fs.writeFileSync(`${DIR}/geometry.json`, JSON.stringify(out))
console.log('sheet projected span:', (sx1 - sx0).toFixed(4), 'x', (sy1 - sy0).toFixed(4), '=> aspect', ((sx1 - sx0) / (sy1 - sy0)).toFixed(3))
console.log('colonies:', out.colonies.length, '| points:', out.colonies.map(c => c.polygons.reduce((s, p) => s + p.length, 0)).join(','))
console.log('lakes:', out.lakes.map(l => `${l.name}(${l.points.length})`).join(' '))
console.log('capital anchors:')
for (const c of out.colonies) console.log(`   ${c.name.padEnd(15)} ${c.capital} @ ${c.capitalXY}`)
await import('fs').then(fs2 => fs2.writeFileSync(`${DIR}/land-projected.json`, JSON.stringify(landRings.map(r => r.map(toU).map(([u, v]) => [+u.toFixed(5), +v.toFixed(5)])))))
console.log('wrote geometry.json, land-projected.json')
