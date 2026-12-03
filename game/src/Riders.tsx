// Postal riders: stationary horsemen scattered inside colony borders. They do not
// move on their own. A future "send rider to colony X" order can be passed in via
// the optional `orders` prop (see RiderOrder); for now it is intentionally unused.
import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { COLONIES, MAP_W, MAP_D } from './mapGeometry'
import { heightAt, inlandAt, pointInRing, toWorld, mulberry32 } from './terrain'
import { getLayout } from './labelLayout'

/** Future hook: ride rider `riderIndex` to the capital of `toColony`. Not acted on yet. */
export interface RiderOrder { riderIndex: number; toColony: string }

const MAX_RIDERS = 10 // per colony
const WORLD_PER_RIDER = 190 // world-unit² of colony area per rider, so small colonies get 1-2 and big ones 10
const RIDER_SCALE = 1.5 // doubled

/**
 * A low-poly horse and rider built from primitives, then merged per material so the whole herd of
 * riders is a handful of InstancedMeshes (one per material) instead of ~15 meshes per rider.
 */
type Part = { geo: THREE.BufferGeometry; mat: number }
const MATS = [
  new THREE.MeshStandardMaterial({ color: '#6b4a2c', roughness: 0.85 }), // 0 horse
  new THREE.MeshStandardMaterial({ color: '#3a2a1c', roughness: 0.9 }), // 1 dark (legs, hat)
  new THREE.MeshStandardMaterial({ color: '#2f4858', roughness: 0.9 }), // 2 cloth
  new THREE.MeshStandardMaterial({ color: '#c8a27a', roughness: 0.9 }), // 3 skin
  new THREE.MeshStandardMaterial({ color: '#8a5a2b', roughness: 0.85 }), // 4 mailbag
]
function makeHorseParts(): THREE.BufferGeometry[] {
  const parts: Part[] = []
  const add = (geo: THREE.BufferGeometry, mat: number, pos: [number, number, number], rotZ = 0) => {
    if (rotZ) geo.rotateZ(rotZ)
    geo.translate(pos[0], pos[1], pos[2])
    parts.push({ geo, mat })
  }
  add(new THREE.CapsuleGeometry(0.55, 1.7, 4, 10), 0, [0, 1.5, 0], Math.PI / 2)
  add(new THREE.CylinderGeometry(0.24, 0.38, 1.1, 8), 0, [1.15, 2.0, 0], -0.5)
  add(new THREE.BoxGeometry(0.85, 0.42, 0.36), 0, [1.65, 2.35, 0])
  for (const [x, z] of [[0.62, 0.34], [0.62, -0.34], [-0.62, 0.34], [-0.62, -0.34]] as [number, number][])
    add(new THREE.CylinderGeometry(0.13, 0.1, 1.35, 6), 1, [x, 0.72, z])
  add(new THREE.CapsuleGeometry(0.28, 0.62, 3, 8), 2, [-0.05, 2.55, 0])
  add(new THREE.SphereGeometry(0.26, 10, 8), 3, [0.02, 3.15, 0])
  add(new THREE.CylinderGeometry(0.34, 0.36, 0.1, 10), 1, [0.02, 3.38, 0])
  add(new THREE.BoxGeometry(0.55, 0.45, 0.3), 4, [-0.5, 2.25, 0.42])
  return MATS.map((_, m) => {
    const g = mergeGeometries(parts.filter((p) => p.mat === m).map((p) => p.geo))!
    return g
  })
}

const polyArea = (ring: [number, number][]) => {
  let a = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]
  return Math.abs(a) / 2
}

/**
 * Rejection-sample up to MAX_RIDERS points inside a colony's largest ring: on land, clear of the border
 * and shore, of the colony's label rectangle, of its state house, and of other riders. (The map has no
 * drawn roads; the house clearance covers the only paths.)
 */
function pickPoints(name: string, rand: () => number): [number, number][] {
  const col = COLONIES.find((c) => c.name === name)!
  const ring = col.polygons.reduce((a, b) => (b.length > a.length ? b : a))
  const us = ring.map((p) => p[0]), vs = ring.map((p) => p[1])
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs)
  // Sheet area -> world area (MAP_W * MAP_D world units² per unit sheet area) decides how many riders fit.
  const worldArea = polyArea(ring) * MAP_W * MAP_D
  const want = Math.max(1, Math.min(MAX_RIDERS, Math.floor(worldArea / WORLD_PER_RIDER)))
  const layout = getLayout(() => 6)
  const label = layout.labels.find((l) => l.name === name)!
  const house = layout.houses.find((h) => h.name === name)!
  const mu = 5 / MAP_W, mv = 5 / MAP_D // keep ~3 world units clear of the border so a rider never stands on the line
  const out: [number, number][] = []
  for (let k = 0; k < 6000 && out.length < want; k++) {
    const u = u0 + rand() * (u1 - u0)
    const v = v0 + rand() * (v1 - v0)
    if (!pointInRing(u, v, ring)) continue
    if (!pointInRing(u + mu, v, ring) || !pointInRing(u - mu, v, ring) ||
        !pointInRing(u, v + mv, ring) || !pointInRing(u, v - mv, ring)) continue
    if (inlandAt(u, v) < 5) continue // off the beach and the cliff edge
    const [x, z] = toWorld(u, v)
    if (Math.abs(x - label.x) < label.width / 2 + 4 && Math.abs(z - label.z) < label.height / 2 + 4) continue
    if (Math.hypot(x - house.x, z - house.z) < house.radius + 5) continue
    let ok = true
    for (const [pu, pv] of out) { const [px, pz] = toWorld(pu, pv); if (Math.hypot(px - x, pz - z) < 12) { ok = false; break } }
    if (ok) out.push([u, v])
  }
  return out
}

export default function Riders({ orders: _orders }: { orders?: RiderOrder[] }) {
  const { geos, matrices } = useMemo(() => {
    const rand = mulberry32(7761)
    const dummy = new THREE.Object3D()
    const matrices: THREE.Matrix4[] = []
    for (const c of COLONIES) {
      for (const [u, v] of pickPoints(c.name, rand)) {
        const [wx, wz] = toWorld(u, v)
        dummy.position.set(wx, heightAt(u, v), wz)
        dummy.rotation.set(0, rand() * Math.PI * 2, 0)
        dummy.scale.setScalar(RIDER_SCALE)
        dummy.updateMatrix()
        matrices.push(dummy.matrix.clone())
      }
    }
    return { geos: makeHorseParts(), matrices }
  }, [])

  return (
    <group>
      {geos.map((g, m) => (
        <instancedMesh
          key={m}
          args={[g, MATS[m], matrices.length]}
          castShadow
          frustumCulled={false}
          ref={(mesh) => {
            if (!mesh) return
            matrices.forEach((mx, i) => mesh.setMatrixAt(i, mx))
            mesh.instanceMatrix.needsUpdate = true
          }}
        />
      ))}
    </group>
  )
}
