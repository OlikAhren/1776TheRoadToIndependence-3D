// Terrain generation for the colonial map.
//
// The land is a heightmap grid. Height comes from three sources:
//   1. a continental falloff, so the coast is low and the interior rises;
//   2. the Appalachian ridge, a curve running roughly parallel to the coast;
//   3. fractal noise for natural variation.
// The coastline itself is cut from the traced colony polygons, so the land
// silhouette matches the historical map rather than being a rectangle.
import { COLONIES } from './mapData'

export const MAP_W = 220
export const MAP_D = 300
export const GRID = 384 // vertices per side -> ~294k triangles, smooth at any zoom

export interface HeightField {
  size: number
  heights: Float32Array
  /** distance from the coast in normalised map units, for colour blending */
  land: Float32Array
}

// The Appalachian ridge, traced through the map in normalised space.
const RIDGE: [number, number][] = [
  [0.455, 0.180], [0.435, 0.250], [0.420, 0.320], [0.408, 0.390],
  [0.398, 0.460], [0.390, 0.530], [0.378, 0.600], [0.362, 0.665], [0.345, 0.725],
]

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Distance from a point to a polyline, in normalised space. */
function distanceToPolyline(px: number, pz: number, line: [number, number][]): number {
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
const EAST_EDGE_SAMPLES = 900
const eastEdgeCache = new Float32Array(EAST_EDGE_SAMPLES)
{
  for (let s = 0; s < EAST_EDGE_SAMPLES; s++) {
    const v = s / (EAST_EDGE_SAMPLES - 1)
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
}

/** The coastline x at a given latitude, interpolated between samples. */
function eastEdgeAt(v: number): number {
  const x = Math.max(0, Math.min(1, v)) * (EAST_EDGE_SAMPLES - 1)
  const i = Math.floor(x)
  const j = Math.min(EAST_EDGE_SAMPLES - 1, i + 1)
  const f = x - i
  return eastEdgeCache[i] * (1 - f) + eastEdgeCache[j] * f
}

/** Build the height field. Heights are in world units. */
export function buildHeightField(): HeightField {
  const n = GRID + 1
  const heights = new Float32Array(n * n)
  const land = new Float32Array(n * n)

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const u = i / GRID
      const v = j / GRID
      const idx = j * n + i

      // Land is everything west of the coastline. North of the colonies it stays
      // land too (Quebec and Nova Scotia on the reference map); the sea is only
      // the Atlantic to the east.
      const edge = eastEdgeAt(v)
      // Land runs west to the sheet edge, and north past the colonies into Canada.
      const onLand = u <= edge || v < 0.035
      land[idx] = onLand ? 1 : 0
      if (!onLand) { heights[idx] = -8; continue }

      // Distance inland from the coast, used for the beach-to-interior ramp.
      const ridgeDist = distanceToPolyline(u, v, RIDGE)
      const inland = Math.min(1, Math.max(0, (edge - u) / 0.30)) // 1 at the coast, 0 far inland

      // Base: a gentle rise away from the sea. The coast is held above the waterline
      // so the ocean plane never cuts across the shoreline.
      let h = 1.4 + (1 - inland) * 2.6

      // The Appalachian ridge: a raised band along the traced line.
      const ridge = Math.exp(-Math.pow(ridgeDist / 0.055, 2))
      h += ridge * 21

      // A second, lower ridge further inland (the Blue Ridge).
      const ridge2 = Math.exp(-Math.pow(Math.abs(ridgeDist - 0.085) / 0.035, 2))
      h += ridge2 * 8

      // Fractal detail, damped near the water so beaches stay clean.
      const detail = noise(u * 9.5, v * 9.5, 4)
      h += detail * 3.2 * (0.35 + inland * 0.65)
      h += noise(u * 24, v * 24, 3) * 1.1

      heights[idx] = h < 0.35 ? 0.35 : h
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

// The sheet shows only the coastal region, not the whole continent. These are the
// normalised map bounds the sheet covers: from a little west of the colonies
// (u = 0.40) out to the Atlantic (u = 1.0), and from the northern coast
// (v = 0.0) down past Georgia (v = 0.85).
export const MAP_U0 = 0.40
export const MAP_U1 = 1.0
export const MAP_V0 = 0.0
export const MAP_V1 = 0.85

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
