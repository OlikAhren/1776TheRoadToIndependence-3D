// Terrain generation for the colonial map.
//
// The land is a heightmap grid. Height comes from three sources:
//   1. a continental falloff, so the coast is low and the interior rises;
//   2. the Appalachian ridge, a curve running roughly parallel to the coast;
//   3. fractal noise for natural variation.
// The coastline itself is cut from the traced colony polygons, so the land
// silhouette matches the historical map rather than being a rectangle.
import { COLONIES } from './mapData'

// The visible sheet in normalised source-map space. It extends well beyond the
// colonies (u 0.508..0.712, v 0.05..0.80) so there is land to the north and west,
// and the Atlantic to the east. MAP_W / MAP_D keep the world scale ~261 units per
// normalised unit on both axes: 0.70 * 261.4 = 183 and 1.15 * 260.9 = 300.
export const MAP_U0 = -0.05
export const MAP_U1 = 0.95
export const MAP_V0 = -0.45
export const MAP_V1 = 1.0
export const MAP_W = 261
export const MAP_D = 378
export const GRID = 384 // vertices per side -> ~294k triangles, smooth at any zoom

// The height-field GRID reaches further than the mapping reference above. The
// camera can see the far north-west corner of the frame, so the mesh has to
// continue well past the colonies in every direction; otherwise the edge of the
// sheet cuts a diagonal line across the sky.
export const GRID_U0 = -0.30
export const GRID_U1 = 0.95
export const GRID_V0 = -0.75
export const GRID_V1 = 1.05

/** Sea floor height, and the water surface the Ocean plane sits at (see Ocean.tsx). */
export const SEA_FLOOR = -1.2
export const WATER_Y = -0.4
/** Lowest land height; keeps all land above the water and above the backdrop paper. */
export const LAND_MIN = 0.6

export interface HeightField {
  size: number
  heights: Float32Array
  /** distance from the coast in normalised map units, for colour blending */
  land: Float32Array
}

// The Appalachian ridge, traced through the map in normalised space.
export const RIDGE: [number, number][] = [
  [0.455, 0.180], [0.435, 0.250], [0.420, 0.320], [0.408, 0.390],
  [0.398, 0.460], [0.390, 0.530], [0.378, 0.600], [0.362, 0.665], [0.345, 0.725],
]

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Distance from a point to a polyline, in normalised space. */
export function distanceToPolyline(px: number, pz: number, line: [number, number][]): number {
  let best = Infinity
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i]
    const [bx, bz] = line[i + 1]
    const dx = bx - ax
    const dz = bz - az
    const len2 = dx * dx + dz * dz
    let t = len2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / len2 : 0
    t = Math.max(0, Math.min(1, t))
    const cx = ax + t * dx
    const cz = az + t * dz
    const d = Math.hypot(px - cx, pz - cz)
    if (d < best) best = d
  }
  return best
}

/** Even-odd point-in-polygon test. */
export function pointInPolygon(px: number, pz: number, points: [number, number][]): boolean {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, zi] = points[i]
    const [xj, zj] = points[j]
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

/** Which colony (if any) contains a point. */
export function colonyAt(px: number, pz: number): string | null {
  for (const [name, shape] of Object.entries(COLONIES)) {
    if (pointInPolygon(px, pz, shape.points)) return name
  }
  return null
}

// Simple value noise with smooth interpolation, seeded so the map is identical
// on every machine and every reload.
function makeNoise(seed: number) {
  const perm = new Uint8Array(512)
  let s = seed
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
  for (let i = 0; i < 256; i++) perm[i] = Math.floor(rand() * 256)
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i]
  const fade = (t: number) => t * t * (3 - 2 * t)
  const grad = (hash: number, x: number, y: number) => {
    const h = hash & 3
    const u = h < 2 ? x : y
    const v = h < 2 ? y : x
    return ((h & 1) ? -u : u) + ((h & 2) ? -v : v)
  }
  const noise2 = (x: number, y: number) => {
    const xi = Math.floor(x) & 255
    const yi = Math.floor(y) & 255
    const xf = x - Math.floor(x)
    const yf = y - Math.floor(y)
    const u = fade(xf)
    const v = fade(yf)
    const aa = perm[perm[xi] + yi]
    const ab = perm[perm[xi] + yi + 1]
    const ba = perm[perm[xi + 1] + yi]
    const bb = perm[perm[xi + 1] + yi + 1]
    const x1 = lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u)
    const x2 = lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u)
    return lerp(x1, x2, v) * 0.5
  }
  const fbm = (x: number, y: number, octaves: number) => {
    let value = 0
    let amp = 1
    let freq = 1
    let norm = 0
    for (let i = 0; i < octaves; i++) {
      value += noise2(x * freq, y * freq) * amp
      norm += amp
      amp *= 0.5
      freq *= 2.03
    }
    return value / norm
  }
  return fbm
}

const noise = makeNoise(20260704)

/**
 * The eastern edge of the land at a given latitude, in normalised map space.
 *
 * The land is one continuous mass: everything west of the coastline is mainland,
 * and the coastline is derived from the easternmost point of the colony shapes at
 * that latitude. That keeps the silhouette honest to the reference map instead
 * of leaving the colonies as separate islands.
 */
const EAST_EDGE_SAMPLES = 1200
const eastEdgeCache = new Float32Array(EAST_EDGE_SAMPLES)
/** How fast the coast drifts east going north (Maine / Nova Scotia) and west going south. */
const NORTH_DRIFT = 0.35
const SOUTH_DRIFT = 0.45
{
  const vAt = (s: number) => GRID_V0 + (s / (EAST_EDGE_SAMPLES - 1)) * (GRID_V1 - GRID_V0)
  for (let s = 0; s < EAST_EDGE_SAMPLES; s++) {
    const v = vAt(s)
    let edge = 0
    for (const shape of Object.values(COLONIES)) {
      // Walk the polygon edges and keep the furthest east crossing at this latitude.
      const pts = shape.points
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, zi] = pts[i]
        const [xj, zj] = pts[j]
        if ((zi > v) === (zj > v)) continue
        const u = xi + ((v - zi) / (zj - zi)) * (xj - xi)
        if (u > edge) edge = u
      }
    }
    eastEdgeCache[s] = edge
  }
  // Extend the coast beyond the colonies so the land never ends in a cut edge:
  // north of the first colony row it keeps going (drifting a little east), south of
  // the last it carries on south-west. Gaps inside the span are forward-filled.
  let s0 = 0
  while (s0 < EAST_EDGE_SAMPLES && eastEdgeCache[s0] <= 0) s0++
  let s1 = EAST_EDGE_SAMPLES - 1
  while (s1 > 0 && eastEdgeCache[s1] <= 0) s1--
  for (let s = s0 + 1; s <= s1; s++) if (eastEdgeCache[s] <= 0) eastEdgeCache[s] = eastEdgeCache[s - 1]
  for (let s = 0; s < s0; s++) eastEdgeCache[s] = eastEdgeCache[s0] + (vAt(s0) - vAt(s)) * NORTH_DRIFT
  for (let s = s1 + 1; s < EAST_EDGE_SAMPLES; s++) eastEdgeCache[s] = eastEdgeCache[s1] - (vAt(s) - vAt(s1)) * SOUTH_DRIFT
  // Smooth the coastline. Raw polygon crossings can produce one-sample spikes
  // (a narrow sliver of land poking into the sea, e.g. off the Chesapeake), so
  // blur the cache along the coast before it is used.
  const smoothed = new Float32Array(EAST_EDGE_SAMPLES)
  const W = 9
  for (let s = 0; s < EAST_EDGE_SAMPLES; s++) {
    let sum = 0
    let n = 0
    for (let k = -W; k <= W; k++) {
      const q = s + k
      if (q < 0 || q >= EAST_EDGE_SAMPLES) continue
      sum += eastEdgeCache[q]
      n++
    }
    smoothed[s] = sum / n
  }
  eastEdgeCache.set(smoothed)

  // The coastline north and south of the colonies is generated, so give it a
  // natural wobble instead of a ruler-straight line. The wobble fades in away
  // from the colonies so nothing shifts where the real coastline starts.
  for (let s = 0; s < EAST_EDGE_SAMPLES; s++) {
    const v = vAt(s)
    const fade = v < 0.05
      ? Math.min(1, Math.max(0, (0.05 - v) / 0.12))
      : v > 0.80
        ? Math.min(1, Math.max(0, (v - 0.80) / 0.12))
        : 0
    if (fade <= 0) continue
    const jitter = Math.sin(v * 41.3) * 0.011 + Math.sin(v * 97.7 + 1.3) * 0.006 + Math.sin(v * 17.1) * 0.009
    eastEdgeCache[s] += jitter * fade
  }
}

/** The coastline u at a given latitude, interpolated between samples. */
export function eastEdgeAt(v: number): number {
  const t = Math.max(0, Math.min(1, (v - GRID_V0) / (GRID_V1 - GRID_V0)))
  const x = t * (EAST_EDGE_SAMPLES - 1)
  const i = Math.floor(x)
  const j = Math.min(EAST_EDGE_SAMPLES - 1, i + 1)
  const f = x - i
  return eastEdgeCache[i] * (1 - f) + eastEdgeCache[j] * f
}

let cachedField: HeightField | null = null

/** Build (once) the height field. Heights are in world units. Read-only for callers. */
export function buildHeightField(): HeightField {
  if (!cachedField) cachedField = computeHeightField()
  return cachedField
}

/**
 * The grid spans the whole EXTENDED sheet: vertex (i, j) is at normalised
 * u = GRID_U0 + i/GRID * (GRID_U1 - GRID_U0), v likewise. Terrain.tsx uses the
 * same mapping. toWorld() is a separate affine map and extrapolates past
 * MAP_U0/MAP_V0, so the mesh can run beyond the reference window.
 */
export const gridU = (i: number) => GRID_U0 + (i / GRID) * (GRID_U1 - GRID_U0)
export const gridV = (j: number) => GRID_V0 + (j / GRID) * (GRID_V1 - GRID_V0)

function computeHeightField(): HeightField {
  const n = GRID + 1
  const heights = new Float32Array(n * n)
  const land = new Float32Array(n * n)

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const u = gridU(i)
      const v = gridV(j)
      const idx = j * n + i

      // Land is everything west of the coastline, which continues north and south
      // of the colonies (see eastEdgeAt). The sea is only the Atlantic to the east.
      const edge = eastEdgeAt(v)
      const onLand = u <= edge
      land[idx] = onLand ? 1 : 0
      if (!onLand) { heights[idx] = SEA_FLOOR; continue }

      // 0 at the coast, 1 from 0.30 normalised units inland.
      const ridgeDist = distanceToPolyline(u, v, RIDGE)
      const inland = Math.min(1, Math.max(0, (edge - u) / 0.30))

      // Base: a very low, flat plain, ~1.0 at the coast and ~0.8 inland. Only the
      // mountain glyphs (Mountains.tsx) carry the drama now.
      let h = 1.0 - inland * 0.2

      // The Appalachian ridge: a gentle raised band along the traced line.
      h += Math.exp(-Math.pow(ridgeDist / 0.055, 2)) * 4.0
      // A second, lower ridge further inland (the Blue Ridge).
      h += Math.exp(-Math.pow(Math.abs(ridgeDist - 0.085) / 0.035, 2)) * 1.6

      // Gentle fractal detail, damped near the water so beaches stay clean.
      h += noise(u * 9.5, v * 9.5, 4) * 1.2 * (0.35 + inland * 0.65)
      h += noise(u * 24, v * 24, 3) * 0.5

      heights[idx] = h < LAND_MIN ? LAND_MIN : h
    }
  }

  // Smooth the height field a little so the mesh has no faceting, but keep
  // the coastline crisp.
  const smooth = new Float32Array(heights)
  for (let j = 1; j < n - 1; j++) {
    for (let i = 1; i < n - 1; i++) {
      const idx = j * n + i
      if (land[idx] === 0) continue
      smooth[idx] = (
        heights[idx] * 4 +
        heights[idx - 1] + heights[idx + 1] +
        heights[idx - n] + heights[idx + n] +
        (heights[idx - n - 1] + heights[idx - n + 1] + heights[idx + n - 1] + heights[idx + n + 1]) * 0.5
      ) / 10
    }
  }
  for (let j = 1; j < n - 1; j++) {
    for (let i = 1; i < n - 1; i++) {
      const idx = j * n + i
      if (land[idx] === 1) heights[idx] = smooth[idx]
    }
  }

  return { size: n, heights, land }
}

/** World-space XZ for a normalised map coordinate. */
export function toWorld(u: number, v: number): [number, number] {
  const wu = (u - MAP_U0) / (MAP_U1 - MAP_U0)
  const wv = (v - MAP_V0) / (MAP_V1 - MAP_V0)
  return [(wu - 0.5) * MAP_W, (wv - 0.5) * MAP_D]
}

/** The normalised map coordinate of a world-space XZ (the inverse of toWorld). */
export function toMap(x: number, z: number): [number, number] {
  const wu = x / MAP_W + 0.5
  const wv = z / MAP_D + 0.5
  return [MAP_U0 + wu * (MAP_U1 - MAP_U0), MAP_V0 + wv * (MAP_V1 - MAP_V0)]
}

/** Bilinear terrain height at a normalised map coordinate (clamped to the sheet). */
export function heightAt(u: number, v: number): number {
  const f = buildHeightField()
  const n = f.size
  const gx = Math.max(0, Math.min(GRID - 1e-4, ((u - GRID_U0) / (GRID_U1 - GRID_U0)) * GRID))
  const gy = Math.max(0, Math.min(GRID - 1e-4, ((v - GRID_V0) / (GRID_V1 - GRID_V0)) * GRID))
  const i = Math.floor(gx), j = Math.floor(gy)
  const fx = gx - i, fy = gy - j
  const a = f.heights[j * n + i], b = f.heights[j * n + i + 1]
  const c = f.heights[(j + 1) * n + i], d = f.heights[(j + 1) * n + i + 1]
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
}

/** True when the nearest grid vertex is land (not the Atlantic). */
export function isLandAt(u: number, v: number): boolean {
  const f = buildHeightField()
  const i = Math.round(((u - GRID_U0) / (GRID_U1 - GRID_U0)) * GRID)
  const j = Math.round(((v - GRID_V0) / (GRID_V1 - GRID_V0)) * GRID)
  if (i < 0 || j < 0 || i > GRID || j > GRID) return false
  return f.land[j * f.size + i] > 0.5
}
