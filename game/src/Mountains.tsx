// Old-map mountain glyphs: faceted grey-brown rock peaks marching along the Appalachian
// RIDGE in staggered rows, like the engraved ranges on the antique map. One InstancedMesh.
import * as THREE from 'three'
import { useMemo } from 'react'
import { heightAt, isLandAt, toWorld, mulberry32 } from './terrain'
import { RIDGE } from './mapGeometry'

export const MOUNTAIN_COUNT = 240
const ROWS = [-0.020, 0, 0.020] // sheet-space offsets perpendicular to the crest: three staggered rows
const MIN_H = 2, MAX_H = 5 // world units tall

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
    // Cumulative arc length along the RIDGE (sheet units) so peaks are spaced evenly along it
    // from the first point (Quebec) to the last (Alabama).
    const segLen: number[] = []
    let total = 0
    for (let i = 0; i < RIDGE.length - 1; i++) {
      const l = Math.hypot(RIDGE[i + 1][0] - RIDGE[i][0], RIDGE[i + 1][1] - RIDGE[i][1])
      segLen.push(l); total += l
    }
    const matrices: THREE.Matrix4[] = []
    const dummy = new THREE.Object3D()
    const perRow = Math.ceil(MOUNTAIN_COUNT / ROWS.length)
    const attempts = perRow * 3
    // Two merged peak shapes (5- and 6-sided) would need two meshes; instead use ONE 6-sided
    // geometry whose per-instance non-uniform scale and yaw give plenty of variety.
    for (let k = 0; k < attempts && matrices.length < MOUNTAIN_COUNT; k++) {
      const row = k % ROWS.length
      const idxInRow = Math.floor(k / ROWS.length)
      // Stagger: odd rows are shifted half a spacing along the crest.
      let s = ((idxInRow + 0.5 + (row === 1 ? 0.5 : 0) + (rand() - 0.5) * 0.5) / perRow) * total
      s = Math.max(0, Math.min(total - 1e-6, s))
      let i = 0
      while (s > segLen[i]) { s -= segLen[i]; i++ }
      const t = s / segLen[i]
      const [ax, ay] = RIDGE[i], [bx, by] = RIDGE[i + 1]
      const tx = bx - ax, ty = by - ay
      const tl = Math.hypot(tx, ty)
      const px = -ty / tl, py = tx / tl
      const off = ROWS[row] + (rand() - 0.5) * 0.008
      const u = ax + tx * t + px * off
      const v = ay + ty * t + py * off
      if (!isLandAt(u, v)) continue
      const h = MIN_H + rand() * (MAX_H - MIN_H)
      const w = h * (0.9 + rand() * 0.6)
      const [wx, wz] = toWorld(u, v)
      dummy.position.set(wx, heightAt(u, v) - 0.1, wz)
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
      <meshStandardMaterial color="#8a7a63" roughness={0.97} metalness={0} flatShading />
    </instancedMesh>
  )
}
