// Ink lines on the map: every colony outline exactly once, plus the coastline.
//
// Both are flat ribbons draped on the terrain. A ribbon's height is the highest terrain
// sample across its width plus a small lift, so it never z-fights and survives the cliff
// slope at the shore. Ribbons are opaque, so overlapping ends can never darken.
import * as THREE from 'three'
import { useMemo } from 'react'
import { getColonyLabels, LABEL_W, LABEL_H, getMapField, heightAtXZ, toWorld, toSheet, inlandAt, isLandAt, type Pt } from './terrain'

const INK = '#2b1d12'
const BORDER_W = 0.62
const COAST_W = 0.72
const LIFT = 0.75
/** Border segments closer than this to the coast are left to the (thicker) coastline. */
const COAST_SNAP = 2.0 // a border sample this close to the shore (or on water) is dropped: the coastline ribbon draws the shore

/** Build ribbon triangles for polylines; `lines` are world-space [x,z] runs. */
function ribbon(lines: Pt[][], width: number, out: { pos: number[]; idx: number[] }) {
  const half = width / 2
  for (const line of lines) {
    const n = line.length
    if (n < 2) continue
    const base = out.pos.length / 3
    for (let i = 0; i < n; i++) {
      // Tangent from the neighbours; normal is its perpendicular. The miter is
      // approximated by averaging the two segment directions (clamped so sharp
      // corners do not spike).
      const p = line[Math.max(0, i - 1)], q = line[Math.min(n - 1, i + 1)]
      let tx = q[0] - p[0], tz = q[1] - p[1]
      const tl = Math.hypot(tx, tz) || 1
      tx /= tl; tz /= tl
      const nx = -tz, nz = tx
      const [x, z] = line[i]
      // Flat across its width, following the centre line only. Sampling the
      // edges too made the ribbon drape down the coastal cliff and smear into
      // a thick blob instead of reading as a drawn line.
      const y = heightAtXZ(x, z) + LIFT
      out.pos.push(x - nx * half, y, z - nz * half, x + nx * half, y, z + nz * half)
      if (i > 0) {
        const a = base + (i - 1) * 2
        out.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
  }
}

/** Extract the land/water boundary of the mask as polylines (world space). */
function coastlines(): Pt[][] {
  const f = getMapField()
  const { W, H, land } = f
  const CW = W + 1 // lattice of pixel corners
  // Boundary edges lie between two 4-neighbour pixels that differ.
  // Each edge joins two corner lattice points.
  const adj = new Map<number, number[]>() // corner -> list of edge ids
  const edges: [number, number][] = []
  const add = (a: number, b: number) => {
    const id = edges.length
    edges.push([a, b])
    if (!adj.has(a)) adj.set(a, [])
    if (!adj.has(b)) adj.set(b, [])
    adj.get(a)!.push(id); adj.get(b)!.push(id)
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const l = land[y * W + x]
      if (x < W - 1 && land[y * W + x + 1] !== l) add(y * CW + x + 1, (y + 1) * CW + x + 1) // vertical edge
      if (y < H - 1 && land[(y + 1) * W + x] !== l) add((y + 1) * CW + x, (y + 1) * CW + x + 1) // horizontal edge
    }
  }
  const used = new Uint8Array(edges.length)
  const walk = (start: number, from: number): number[] => {
    const chain: number[] = []
    let cur = start
    for (;;) {
      const next = (adj.get(cur) || []).find((e) => !used[e])
      if (next === undefined) break
      used[next] = 1
      const [a, b] = edges[next]
      cur = a === cur ? b : a
      chain.push(cur)
    }
    void from
    return chain
  }
  const lines: Pt[][] = []
  for (let e = 0; e < edges.length; e++) {
    if (used[e]) continue
    used[e] = 1
    const [a, b] = edges[e]
    const fwd = walk(b, a)
    const back = walk(a, b).reverse()
    const corners = [...back, a, b, ...fwd]
    if (corners.length < 24) continue // ignore specks
    // Corners -> world, then smooth the pixel staircase. The mask is 850 px wide, so a
    // raw edge is a 0.36-unit staircase; eight 3-tap passes bring it under a pixel.
    let pts: Pt[] = corners.map((k) => toWorld((k % CW) / W, Math.floor(k / CW) / H))
    for (let pass = 0; pass < 8; pass++) {
      const s: Pt[] = pts.map((p, i) => {
        if (i === 0 || i === pts.length - 1) return p
        return [(pts[i - 1][0] + p[0] * 2 + pts[i + 1][0]) / 4, (pts[i - 1][1] + p[1] * 2 + pts[i + 1][1]) / 4] as Pt
      })
      pts = s
    }
    lines.push(pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1))
    // One more gentle pass after thinning, to keep the ribbon smooth.
  }
  return lines
}

/**
 * Colony borders as world-space runs, drawn ONCE each.
 *
 * Borders are the geometric boundary of the colony label grid (terrain.ts getColonyLabels): every
 * cell edge whose two sides carry different labels. A shared edge (Massachusetts / Connecticut,
 * Connecticut / Rhode Island, ...) is a single edge between two cells, so it exists exactly once
 * however many colonies touch it - no proximity heuristic, no double strokes, no leftover stubs.
 * The edges are chained into polylines and smoothed like the coastline. Any sample that is on water
 * or within COAST_SNAP of the shore (ocean, bay or lake) is dropped, so the border simply stops
 * there and the coastline ribbon draws the shore.
 */
function colonyRuns(): Pt[][] {
  const g = getColonyLabels()
  const W = LABEL_W, H = LABEL_H, CW = W + 1
  const adj = new Map<number, number[]>()
  const edges: [number, number][] = []
  const add = (a: number, b: number) => {
    const id = edges.length
    edges.push([a, b])
    if (!adj.has(a)) adj.set(a, [])
    if (!adj.has(b)) adj.set(b, [])
    adj.get(a)!.push(id); adj.get(b)!.push(id)
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const l = g[y * W + x]
    if (x < W - 1 && g[y * W + x + 1] !== l) add(y * CW + x + 1, (y + 1) * CW + x + 1)
    if (y < H - 1 && g[(y + 1) * W + x] !== l) add((y + 1) * CW + x, (y + 1) * CW + x + 1)
  }
  const used = new Uint8Array(edges.length)
  const walk = (start: number): number[] => {
    const chain: number[] = []
    let cur = start
    for (;;) {
      const e = (adj.get(cur) || []).find((k) => !used[k])
      if (e === undefined) break
      used[e] = 1
      const [a, b] = edges[e]
      cur = a === cur ? b : a
      chain.push(cur)
    }
    return chain
  }
  const runs: Pt[][] = []
  for (let e = 0; e < edges.length; e++) {
    if (used[e]) continue
    used[e] = 1
    const [a, b] = edges[e]
    const fwd = walk(b)
    const back = walk(a).reverse()
    const corners = [...back, a, b, ...fwd]
    if (corners.length < 12) continue
    // Corner -> world, then 8 smoothing passes to remove the 0.6-unit staircase (ends stay put).
    let pts: Pt[] = corners.map((k) => toWorld((k % CW) / W, Math.floor(k / CW) / H))
    for (let pass = 0; pass < 8; pass++) {
      const prev = pts
      pts = prev.map((p, i) => (i === 0 || i === prev.length - 1) ? p
        : [(prev[i - 1][0] + p[0] * 2 + prev[i + 1][0]) / 4, (prev[i - 1][1] + p[1] * 2 + prev[i + 1][1]) / 4] as Pt)
    }
    pts = pts.filter((_, i) => i % 3 === 0 || i === pts.length - 1)
    // Split at every sample on/near the shore or on water.
    let run: Pt[] = []
    for (const q of pts) {
      const [u, v] = toSheet(q[0], q[1])
      const wet = !isLandAt(u, v) || inlandAt(u, v) < COAST_SNAP
      if (wet) { if (run.length >= 6) runs.push(run); run = [] } else run.push(q)
    }
    if (run.length >= 6) runs.push(run)
  }
  return runs
}

export default function ColonyBorders() {
  const { borderGeo, coastGeo } = useMemo(() => {
    const mk = (lines: Pt[][], w: number) => {
      const out = { pos: [] as number[], idx: [] as number[] }
      ribbon(lines, w, out)
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3))
      g.setIndex(out.idx)
      return g
    }
    const runs = colonyRuns()
    return { borderGeo: mk(runs, BORDER_W), coastGeo: mk(coastlines(), COAST_W) }
  }, [])

  return (
    <group>
      <mesh geometry={borderGeo} renderOrder={2} frustumCulled={false}>
        <meshBasicMaterial color={INK} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh geometry={coastGeo} renderOrder={3} frustumCulled={false}>
        <meshBasicMaterial color="#1f140b" side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  )
}
