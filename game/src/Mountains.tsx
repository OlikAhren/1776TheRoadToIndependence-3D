// Old-map mountain glyphs: faceted grey-brown rock peaks marching along the Appalachian
// RIDGE in staggered rows, like the engraved ranges on the antique map. One InstancedMesh.
import * as THREE from 'three'
import { useMemo } from 'react'
import { heightAt, isLandAt, inlandAt, colonyIndexAt, toWorld, mulberry32 } from './terrain'
import { RIDGE, MAP_W } from './mapGeometry'
import { inBritRibbon } from './britRibbon'
import { territoryWords, clearOfTerritory } from './territory'

export const MOUNTAIN_COUNT = 240
// Five staggered rows across a band centred on RIDGE. Row offsets are fractions (-1..1) of the local
// half-width, which itself wanders between HALF_MIN and HALF_MAX sheet units (0.06-0.10 either side),
// so the range has irregular width instead of reading as a line.
const ROWS = [-1, -0.45, 0.45, 1]
const HALF_MIN = 0.06, HALF_MAX = 0.10
const MIN_H = 4, MAX_H = 9 // world units tall

/**
 * A rocky peak: a 5- or 6-sided pyramid with a jittered apex and a pinched, uneven rim so
 * no two faces are alike. Non-indexed -> every face has its own normal (flat shading).
 * Base on y = 0, unit height, roughly unit width.
 */
function makePeakGeometry(sides: number, seed: number): THREE.BufferGeometry {
  const rand = mulberry32(seed)
  const ring: [number, number, number][] = []
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + (rand() - 0.5) * 0.35
    const r = 0.5 * (0.8 + rand() * 0.4)
    ring.push([Math.cos(a) * r, 0, Math.sin(a) * r])
  }
  const apex: [number, number, number] = [(rand() - 0.5) * 0.16, 1, (rand() - 0.5) * 0.16]
  const tris: number[][] = []
  for (let i = 0; i < sides; i++) {
    tris.push(ring[i], ring[(i + 1) % sides], apex)
    // The underside is never seen, but keep the solid closed for shadow casting.
    tris.push(ring[(i + 1) % sides], ring[i], [0, 0, 0])
  }
  const pos = new Float32Array(tris.length * 3)
  tris.forEach((p, i) => pos.set(p, i * 3))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

export default function Mountains() {
  const { geometry, matrices } = useMemo(() => {
    const rand = mulberry32(1776)
    // Cumulative arc length along the RIDGE (sheet units).
    const segLen: number[] = []
    let total = 0
    for (let i = 0; i < RIDGE.length - 1; i++) {
      const l = Math.hypot(RIDGE[i + 1][0] - RIDGE[i][0], RIDGE[i + 1][1] - RIDGE[i][1])
      segLen.push(l); total += l
    }
    const matrices: THREE.Matrix4[] = []
    const dummy = new THREE.Object3D()
    // The "French Territory" / "Spanish Territory" lettering lies flat on the ground: no peak may
    // stand on it, and none may hide behind the flag that goes with it.
    const territory = territoryWords()
    const perRow = Math.ceil(MOUNTAIN_COUNT / ROWS.length)
    const attempts = perRow * ROWS.length * 3
    for (let k = 0; k < attempts && matrices.length < MOUNTAIN_COUNT; k++) {
      const row = k % ROWS.length
      const idxInRow = Math.floor(k / ROWS.length)
      // Position along the crest: even spacing + jitter, odd rows shifted half a step (staggered).
      const along = (idxInRow + 0.5 + (row % 2 ? 0.5 : 0) + (rand() - 0.5) * 0.9) / (perRow * 1.0)
      let s = Math.max(0, Math.min(total - 1e-6, (along % 1) * total))
      const sFrac = s / total
      let i = 0
      while (s > segLen[i]) { s -= segLen[i]; i++ }
      const t = s / segLen[i]
      const [ax, ay] = RIDGE[i], [bx, by] = RIDGE[i + 1]
      const tx = bx - ax, ty = by - ay
      const tl = Math.hypot(tx, ty)
      const px = -ty / tl, py = tx / tl // unit normal to the crest (sheet space)
      // Local half-width: a slow sine wanders between HALF_MIN and HALF_MAX along the crest.
      const half = HALF_MIN + (HALF_MAX - HALF_MIN) * (0.5 + 0.5 * Math.sin(sFrac * 23 + 1.3) * Math.cos(sFrac * 9))
      const off = ROWS[row] * half + (rand() - 0.5) * 0.03
      const u = ax + tx * t + px * off
      const v = ay + ty * t + py * off
      // Height varies along the range (slow swell) and is taller toward the centre line.
      const swell = 0.5 + 0.5 * Math.sin(sFrac * 17 + 0.4)
      const centre = 1 - Math.min(1, Math.abs(off) / HALF_MAX) * 0.5
      const q = Math.min(1, Math.max(0, 0.15 + 0.45 * swell * centre + 0.4 * rand()))
      const h = MIN_H + q * (MAX_H - MIN_H)
      const w = h * (0.9 + rand() * 0.6)
      const reach = (w * 0.5) / MAP_W + 0.004 // sheet-u footprint radius plus a small margin
      // Must be land, off the beach, and clear of every colony polygon (centre + 4 footprint points):
      // the range never covers a colony.
      if (!isLandAt(u, v) || inlandAt(u, v) < 5) continue
      if (colonyIndexAt(u, v) >= 0 || colonyIndexAt(u + reach, v) >= 0 || colonyIndexAt(u - reach, v) >= 0 ||
          colonyIndexAt(u, v + reach * 0.5) >= 0 || colonyIndexAt(u, v - reach * 0.5) >= 0) continue
      const [wx, wz] = toWorld(u, v)
      // Peaks never stand in the "British Territory" lettering.
      if (inBritRibbon(wx, wz, 9)) continue
      // ...nor on the French or Spanish territory words, or on their flags.
      if (!clearOfTerritory(wx, wz, territory, 4)) continue
      dummy.position.set(wx, heightAt(u, v) - 0.15, wz)
      dummy.rotation.set(0, rand() * Math.PI * 2, 0)
      dummy.scale.set(w, h, w * (0.8 + rand() * 0.4))
      dummy.updateMatrix()
      matrices.push(dummy.matrix.clone())
    }
    return { geometry: makePeakGeometry(6, 1776), matrices }
  }, [])

  return (
    <instancedMesh
      args={[geometry, undefined, matrices.length]}
      castShadow
      receiveShadow
      ref={(mesh) => {
        if (!mesh) return
        matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
        mesh.instanceMatrix.needsUpdate = true
        mesh.computeBoundingSphere()
      }}
    >
      <meshStandardMaterial color="#9d8c70" roughness={0.97} metalness={0} flatShading />
    </instancedMesh>
  )
}
