// Label + state-house layout, computed once and shared by MapLabels and StateHouses.
//
// For each colony we find the "pole of inaccessibility" (the interior point farthest from
// the border) with a rasterised distance transform, then fit the colony's full name
// inside the inscribed circle, then keep the state house clear of the title.
import { COLONY_SHAPES, toWorld, distanceTransform, pointInRing, type Pt } from './terrain'
import { COLONIES } from './mapGeometry'

export const HOUSE_R = 2.0 // footprint radius of an ordinary state house, world units
export const GRAND_HOUSE_R = 2.5 // Independence Hall (Pennsylvania)
export const houseRadius = (name: string) => (name === 'Pennsylvania' ? GRAND_HOUSE_R : HOUSE_R)

const GRID = 128 // the local rasterisation grid per colony
const PAD = 2 // empty cells around the shape so the border cells have distance 0
const FIT = 0.9 // label width and height <= 2 * inscribedRadius * FIT
const OVERHANG = 1.15 // small colonies may overhang the polygon by up to 15%
const MIN_W = 7.5 // legibility floor for the label width, world units
const MAX_W = 34 // and a cap so big colonies do not get billboard-sized names

export interface Candidate { x: number; z: number; r: number } // world position + inscribed radius (world units)

export interface LabelPlacement {
  name: string
  x: number
  z: number
  width: number
  height: number
  r: number
  candidates: Candidate[]
}
export interface HousePlacement { name: string; x: number; z: number; radius: number; grand: boolean }
export interface Layout { labels: LabelPlacement[]; houses: HousePlacement[] }

/** Text aspect ratio (width / height) for the label texture; supplied by the label renderer. */
export type AspectFn = (name: string) => number

/** Top-8 inscribed-circle candidates of one colony (world coordinates). */
function poleCandidates(ci: number): Candidate[] {
  const shape = COLONY_SHAPES[ci]
  const rings: Pt[][] = shape.rings.map((r) => r.map(([u, v]) => toWorld(u, v)))
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
  for (const r of rings) for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z) }
  // One uniform cell size so distances in cells convert to world units with a single factor.
  const cell = Math.max(x1 - x0, z1 - z0) / (GRID - 2 * PAD)
  const inside = new Uint8Array(GRID * GRID)
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const x = x0 + (gx - PAD + 0.5) * cell, z = z0 + (gy - PAD + 0.5) * cell
      for (const r of rings) if (pointInRing(x, z, r)) { inside[gy * GRID + gx] = 1; break }
    }
  }
  // Chamfer distance to the nearest outside cell, in cells. Its maximum is the pole.
  const dist = distanceTransform(inside, GRID, GRID)
  // Greedy top-8: highest distance first, rejecting cells within half a radius of an accepted one
  // so the candidates are genuinely different spots, not a cluster around the same peak.
  const order: number[] = []
  for (let i = 0; i < dist.length; i++) if (dist[i] > 0.5) order.push(i)
  order.sort((a, b) => dist[b] - dist[a])
  const out: Candidate[] = []
  for (const i of order) {
    const x = x0 + ((i % GRID) - PAD + 0.5) * cell, z = z0 + (((i / GRID) | 0) - PAD + 0.5) * cell
    const r = dist[i] * cell
    if (out.every((c) => Math.hypot(c.x - x, c.z - z) > Math.max(c.r, r) * 0.5)) out.push({ x, z, r })
    if (out.length >= 8) break
  }
  return out
}

/** Distance from a point to an axis-aligned rectangle (0 when inside). */
function rectDist(px: number, pz: number, cx: number, cz: number, hw: number, hh: number) {
  const dx = Math.max(Math.abs(px - cx) - hw, 0), dz = Math.max(Math.abs(pz - cz) - hh, 0)
  return Math.hypot(dx, dz)
}
const rectsOverlap = (ax: number, az: number, aw: number, ah: number, bx: number, bz: number, bw: number, bh: number, pad = 0.6) =>
  Math.abs(ax - bx) < (aw + bw) / 2 + pad && Math.abs(az - bz) < (ah + bh) / 2 + pad

/**
 * Size rule for a label of text aspect `aspect` in an inscribed circle of radius r:
 *   width, height <= 2 r * 0.9     (the full name fits inside the polygon)
 * Small colonies whose fitted width would fall under the legibility floor may overhang
 * the polygon by up to 15% (width <= 2 r * 1.15) - the text is never truncated.
 */
export function fitLabel(r: number, aspect: number): { width: number; height: number } {
  const lim = 2 * r * FIT
  let width = Math.min(lim, lim * aspect, MAX_W) // height = width / aspect <= lim
  if (width < MIN_W) width = Math.min(MIN_W, 2 * r * OVERHANG, 2 * r * OVERHANG * aspect)
  return { width, height: width / aspect }
}

let cached: Layout | null = null
export function getLayout(aspectOf: AspectFn): Layout {
  if (cached) return cached
  const houses: HousePlacement[] = COLONIES.map((c) => {
    const [x, z] = toWorld(c.capital.u, c.capital.v)
    return { name: c.name, x, z, radius: houseRadius(c.name), grand: c.name === 'Pennsylvania' }
  })
  const labels: LabelPlacement[] = []
  const placed: LabelPlacement[] = [] // in placement order (labels[] is indexed by colony)
  // Place small colonies first: they have the fewest options.
  const order = COLONY_SHAPES.map((_, i) => i).sort((a, b) => {
    const ra = poleCandidates(a)[0]?.r ?? 0, rb = poleCandidates(b)[0]?.r ?? 0
    return ra - rb
  })
  for (const ci of order) {
    const name = COLONY_SHAPES[ci].name
    const house = houses[ci]
    const aspect = aspectOf(name)
    const cands = poleCandidates(ci)
    // A candidate is acceptable if the label (a) keeps the house clear: centre distance
    // >= house radius + label half width, then relaxed to true rectangle clearance, and
    // (b) does not overlap any label already placed.
    const test = (c: Candidate, strict: boolean) => {
      const { width, height } = fitLabel(c.r, aspect)
      if (strict) { if (Math.hypot(c.x - house.x, c.z - house.z) < house.radius + width / 2) return null }
      else if (rectDist(house.x, house.z, c.x, c.z, width / 2, height / 2) < house.radius + 0.4) return null
      for (const o of placed) if (rectsOverlap(c.x, c.z, width, height, o.x, o.z, o.width, o.height)) return null
      return { width, height }
    }
    let pick: { c: Candidate; width: number; height: number } | null = null
    for (const strict of [true, false]) {
      for (const c of cands) { const t = test(c, strict); if (t) { pick = { c, ...t }; break } }
      if (pick) break
    }
    if (!pick) {
      // Every candidate is blocked: keep the best one and shrink the text until it clears the house
      // (the name is scaled, never cut).
      const c = cands[0]
      let { width, height } = fitLabel(c.r, aspect)
      for (let s = 0; s < 8 && rectDist(house.x, house.z, c.x, c.z, width / 2, height / 2) < house.radius + 0.4; s++) { width *= 0.88; height *= 0.88 }
      pick = { c, width, height }
    }
    const lp = { name, x: pick.c.x, z: pick.c.z, width: pick.width, height: pick.height, r: pick.c.r, candidates: cands }
    labels[ci] = lp
    placed.push(lp)
  }
  cached = { labels, houses }
  return cached
}
