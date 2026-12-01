// Old-map mountain glyphs: small angular peaks marching along the Appalachian
// ridge, like the engraved ranges on the antique reference map. One InstancedMesh.
import * as THREE from 'three'
import { useMemo } from 'react'
import { RIDGE, heightAt, isLandAt, toWorld } from './terrain'

const COUNT = 190
const ROW_OFFSET = 0.042 // normalised units either side of the ridge line

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A 4-sided pyramid with a slightly off-centre apex, base on y = 0, unit size. */
function makePeakGeometry(): THREE.BufferGeometry {
  const a = [-0.5, 0, -0.5], b = [0.5, 0, -0.5], c = [0.5, 0, 0.5], d = [-0.5, 0, 0.5]
  const apex = [0.08, 1, -0.05]
  const tris = [a, b, apex, b, c, apex, c, d, apex, d, a, apex, a, d, c, a, c, b]
  const pos = new Float32Array(tris.length * 3)
  tris.forEach((p, i) => pos.set(p, i * 3))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.computeVertexNormals() // non-indexed -> each face keeps its own normal (faceted)
  return g
}

export default function Mountains() {
  const { geometry, matrices } = useMemo(() => {
    const rand = mulberry32(1776)
    // Cumulative arc length along the ridge, so peaks are spaced evenly along it.
    const segLen: number[] = []
    let total = 0
    for (let i = 0; i < RIDGE.length - 1; i++) {
      const l = Math.hypot(RIDGE[i + 1][0] - RIDGE[i][0], RIDGE[i + 1][1] - RIDGE[i][1])
      segLen.push(l); total += l
    }
    const matrices: THREE.Matrix4[] = []
    const dummy = new THREE.Object3D()
    for (let k = 0; k < COUNT; k++) {
      const row = k % 2 === 0 ? -1 : 1
      let s = ((k >> 1) + 0.5 + (rand() - 0.5) * 0.7) / (COUNT / 2) * total
      s = Math.max(0, Math.min(total - 1e-6, s))
      let i = 0
      while (s > segLen[i]) { s -= segLen[i]; i++ }
      const t = s / segLen[i]
      const [ax, ay] = RIDGE[i], [bx, by] = RIDGE[i + 1]
      // Unit tangent and its perpendicular; rows sit +-ROW_OFFSET (plus jitter) off the line.
      const tx = bx - ax, ty = by - ay
      const tl = Math.hypot(tx, ty)
      const px = -ty / tl, py = tx / tl
      const off = row * ROW_OFFSET + (rand() - 0.5) * 0.02
      const u = ax + tx * t + px * off
      const v = ay + ty * t + py * off
      if (!isLandAt(u, v)) continue
      // Small glyphs, like the engraved peaks on the antique map. A tree is
      // roughly 1.5 units tall, so a peak should read as a little mountain,
      // not a wall.
      const size = 1.05 + rand() * 1.5
      const [wx, wz] = toWorld(u, v)
      dummy.position.set(wx, heightAt(u, v) - 0.15, wz)
      dummy.rotation.set(0, rand() * Math.PI * 2, 0)
      dummy.scale.set(size * (0.85 + rand() * 0.3), size * (0.9 + rand() * 0.2), size * (0.85 + rand() * 0.3))
      dummy.updateMatrix()
      matrices.push(dummy.matrix.clone())
    }
    return { geometry: makePeakGeometry(), matrices }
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
      <meshStandardMaterial color="#9b8461" roughness={0.95} metalness={0} flatShading />
    </instancedMesh>
  )
}
