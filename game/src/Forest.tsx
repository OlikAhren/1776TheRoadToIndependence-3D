// Trees, scattered over the land and instanced so the whole forest costs one
// draw call. Placement is deterministic, and trees avoid the beach, the high
// peaks and the colony capitals.
import React from 'react'
import * as THREE from 'three'
import { useMemo } from 'react'
import { buildHeightField, toWorld, heightAt, isLandAt, RIDGE, distanceToPolyline, colonyAt, MAP_U0, MAP_U1, MAP_V0, MAP_V1 } from './terrain'
import { COLONIES } from './mapData'

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A hand-built tree: tapered trunk plus layered foliage cones. */
function makeTreeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []

  const trunk = new THREE.CylinderGeometry(0.09, 0.16, 1.15, 7, 2)
  trunk.translate(0, 0.58, 0)
  parts.push(trunk)

  const tiers = [
    { r: 0.66, h: 0.82, y: 1.12 },
    { r: 0.52, h: 0.76, y: 1.56 },
    { r: 0.34, h: 0.66, y: 1.96 },
  ]
  for (const t of tiers) {
    const cone = new THREE.ConeGeometry(t.r, t.h, 9, 2)
    cone.translate(0, t.y, 0)
    parts.push(cone)
  }

  const merged = mergeGeometries(parts)
  parts.forEach((p) => p.dispose())
  return merged!
}

/** Minimal geometry merge (avoids pulling in the BufferGeometryUtils addon). */
function mergeGeometries(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const attrNames = Object.keys(geoms[0].attributes)
  const out = new THREE.BufferGeometry()
  for (const name of attrNames) {
    const itemSize = geoms[0].attributes[name].itemSize
    const total = geoms.reduce((s, g) => s + g.attributes[name].array.length, 0)
    const arr = new Float32Array(total)
    let offset = 0
    for (const g of geoms) {
      arr.set(g.attributes[name].array as Float32Array, offset)
      offset += g.attributes[name].array.length
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, itemSize))
  }
  let indexTotal = 0
  for (const g of geoms) indexTotal += g.index ? g.index.count : g.attributes.position.count
  const indices = new Uint32Array(indexTotal)
  let io = 0
  let vo = 0
  for (const g of geoms) {
    const count = g.index ? g.index.count : g.attributes.position.count
    if (g.index) {
      for (let i = 0; i < count; i++) indices[io++] = g.index.array[i] + vo
    } else {
      for (let i = 0; i < count; i++) indices[io++] = i + vo
    }
    vo += g.attributes.position.count
  }
  out.setIndex(new THREE.BufferAttribute(indices, 1))
  return out
}

export default function Forest({ count = 600 }: { count?: number }) {
  const { geometry, matrices } = useMemo(() => {
    buildHeightField()
    const rand = mulberry32(424242)
    const treeGeo = makeTreeGeometry()
    const matrices: THREE.Matrix4[] = []
    const dummy = new THREE.Object3D()

    // Capital clearings, so the state houses are not buried in trees.
    const capitals = Object.values(COLONIES).map((c) => c.capital)

    let tries = 0
    while (matrices.length < count && tries < count * 200) {
      tries++
      // Candidates are drawn over the whole extended sheet.
      const u = MAP_U0 + rand() * (MAP_U1 - MAP_U0)
      const v = MAP_V0 + rand() * (MAP_V1 - MAP_V0)
      if (!isLandAt(u, v)) continue
      const h = heightAt(u, v)
      if (h < 1.0 || h > 8) continue // no trees on beaches or bare peaks
      // Concentrate trees along the mountain range: near-certain within 0.10 of
      // the RIDGE, rare elsewhere.
      const nearRidge = distanceToPolyline(u, v, RIDGE) < 0.10
      if (rand() > (nearRidge ? 0.95 : 0.06)) continue
      // Colony interiors stay sparse (but not empty).
      if (colonyAt(u, v) && rand() > 0.2) continue
      let tooClose = false
      for (const [cu, cv] of capitals) {
        if (Math.hypot(cu - u, cv - v) < 0.028) { tooClose = true; break }
      }
      if (tooClose) continue

      const [wx, wz] = toWorld(u, v)
      const scale = 0.72 + rand() * 0.7 + Math.min(0.3, h / 20)
      dummy.position.set(wx, h - 0.15, wz)
      dummy.rotation.y = rand() * Math.PI * 2
      dummy.scale.set(scale * (0.85 + rand() * 0.3), scale, scale * (0.85 + rand() * 0.3))
      dummy.updateMatrix()
      matrices.push(dummy.matrix.clone())
    }
    return { geometry: treeGeo, matrices }
  }, [count])

  const ref = React.useRef<THREE.InstancedMesh>(null)
  React.useEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [matrices])

  return (
    <instancedMesh ref={ref} args={[geometry, undefined, matrices.length]} castShadow receiveShadow>
      <meshStandardMaterial color="#4f6b3c" roughness={0.92} metalness={0} flatShading />
    </instancedMesh>
  )
}
