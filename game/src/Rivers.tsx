// A few small rivers in the wild western part of the map. They run west from the ridge country
// towards the Atlantic, meandering as they go, and they are kept strictly WEST of the
// "British Territory" lettering (the ribbon's western edge), so the two never overlap.
import * as THREE from 'three'
import { useMemo } from 'react'
import { isLandAt, ridgeUAt, toWorld, heightAtXZ, mulberry32, type Pt } from './terrain'

const RIVER_W = 0.55
const LIFT = 0.5
/** How far west of the crest the rivers start, in sheet units (past the lettering's edge). */
const WEST_OF_RIBBON = 0.15

/** Ribbon triangles for a polyline, draped on the terrain (the colony borders use the same trick). */
function ribbon(lines: Pt[][], width: number) {
  const half = width / 2
  const pos: number[] = []
  const idx: number[] = []
  for (const line of lines) {
    const n = line.length
    if (n < 2) continue
    const base = pos.length / 3
    for (let i = 0; i < n; i++) {
      const p = line[Math.max(0, i - 1)], q = line[Math.min(n - 1, i + 1)]
      let tx = q[0] - p[0], tz = q[1] - p[1]
      const tl = Math.hypot(tx, tz) || 1
      tx /= tl; tz /= tl
      const nx = -tz, nz = tx
      const [x, z] = line[i]
      const y = heightAtXZ(x, z) + LIFT
      pos.push(x - nx * half, y, z - nz * half, x + nx * half, y, z + nz * half)
      if (i > 0) {
        const a = base + (i - 1) * 2
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

/** One river: a meandering run west from the ridge country, ending at the shore or the map edge. */
function riverPath(v0: number, phase: number): Pt[] {
  const pts: Pt[] = []
  let u = ridgeUAt(v0) - WEST_OF_RIBBON
  let v = v0
  for (let i = 0; i < 700; i++) {
    if (u < -0.15) break
    if (!isLandAt(u, v)) break
    pts.push(toWorld(u, v) as Pt)
    // A slow meander south, with a second smaller wiggle across it.
    v += Math.sin(i * 0.045 + phase) * 0.0016 + Math.sin(i * 0.011 + phase * 2.1) * 0.0022 - 0.0003
    u -= 0.0032 + 0.0008 * Math.sin(i * 0.07 + phase)
    // Stay west of the lettering: the ribbon's western edge follows the crest.
    const limit = ridgeUAt(v) - WEST_OF_RIBBON
    if (u > limit) u = limit
  }
  return pts
}

/** A river out in the western mountains: it starts among the peaks and runs down to the coast. */
function mountainRiverPath(phase: number): Pt[] {
  const pts: Pt[] = []
  let u = -0.50, v = 0.40
  for (let i = 0; i < 500; i++) {
    if (!isLandAt(u, v)) break
    pts.push(toWorld(u, v) as Pt)
    v += 0.0016 + Math.sin(i * 0.05 + phase) * 0.0012
    u -= 0.0020 + Math.sin(i * 0.03 + phase * 1.7) * 0.0010
    if (u < -1.15) break
  }
  return pts
}

export default function Rivers() {
  const geometry = useMemo(() => {
    const rand = mulberry32(17760201)
    // Five rivers: four run west from the ridge country, and the middle one has moved far left
    // to run down through the western mountains.
    const starts = [0.33, 0.39, 0.56, 0.62]
    const lines = starts
      .map((v) => riverPath(v, rand() * 6.28))
      .concat([mountainRiverPath(rand() * 6.28)])
      .filter((p) => p.length > 12)
    return ribbon(lines, RIVER_W)
  }, [])

  return (
    <mesh geometry={geometry} renderOrder={2} frustumCulled={false}>
      <meshBasicMaterial color="#24506e" transparent opacity={0.95} toneMapped={false} />
    </mesh>
  )
}
