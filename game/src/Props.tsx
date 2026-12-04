// Frontier props and shipping: Native Americans and buffalo on the western frontier (east of the
// range, in New York / Pennsylvania / Virginia) and British naval + merchant ships off the Atlantic
// coast. Low-poly primitives, merged per material and instanced, so each group is a few draw calls.
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { COLONIES } from './mapGeometry'
import { toWorld, toSheet, heightAtXZ, isLandAt, inlandAt, offshoreAt, colonyIndexAt, mulberry32, WATER_Y } from './terrain'
import { britRibbon, inBritRibbon } from './britRibbon'
import { territoryWords, clearOfTerritory } from './territory'

type Part = { geo: THREE.BufferGeometry; mat: number }
function mergePerMaterial(parts: Part[], nMats: number): THREE.BufferGeometry[] {
  return Array.from({ length: nMats }, (_, m) => {
    const g = parts.filter((p) => p.mat === m).map((p) => p.geo)
    return g.length ? mergeGeometries(g)! : new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Array(9).fill(0), 3))
  })
}
const mk = (parts: Part[]) => (geo: THREE.BufferGeometry, mat: number, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scl: [number, number, number] = [1, 1, 1]) => {
  geo.scale(...scl)
  geo.rotateX(rot[0]); geo.rotateY(rot[1]); geo.rotateZ(rot[2])
  geo.translate(...pos)
  parts.push({ geo, mat })
}
const std = (color: string, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness, flatShading: true })

// ---------- Native Americans ----------
const NAT_MATS = [std('#8a5a3a'), std('#6b4a2c'), std('#3a2a1c'), std('#a8412f'), std('#d8cfae')] // skin, buckskin, hair, accent, feather/spear
function nativeGeo() {
  const parts: Part[] = []; const add = mk(parts)
  add(new THREE.CylinderGeometry(0.18, 0.15, 1.0, 6), 1, [-0.14, 0.5, 0]); add(new THREE.CylinderGeometry(0.18, 0.15, 1.0, 6), 1, [0.14, 0.5, 0])
  add(new THREE.CylinderGeometry(0.32, 0.26, 0.9, 7), 0, [0, 1.4, 0])
  add(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 7), 3, [0, 1.15, 0])
  add(new THREE.SphereGeometry(0.24, 8, 6), 0, [0, 2.1, 0])
  add(new THREE.SphereGeometry(0.25, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), 2, [0, 2.15, 0])
  add(new THREE.BoxGeometry(0.06, 0.5, 0.2), 4, [0, 2.5, -0.1], [-0.3, 0, 0])
  add(new THREE.CylinderGeometry(0.03, 0.03, 3.2, 4), 4, [0.5, 1.7, 0.1], [0.15, 0, 0])
  add(new THREE.ConeGeometry(0.08, 0.3, 4), 4, [0.5, 3.4, 0.55], [0.15, 0, 0])
  return mergePerMaterial(parts, NAT_MATS.length)
}
// ---------- Buffalo ----------
const BUF_MATS = [std('#4a3424'), std('#2f2218'), std('#d8cfae')]
function buffaloGeo() {
  const parts: Part[] = []; const add = mk(parts)
  add(new THREE.BoxGeometry(2.6, 1.3, 1.3), 0, [0, 1.35, 0])
  add(new THREE.SphereGeometry(0.95, 8, 6), 1, [0.5, 1.9, 0], [0, 0, 0], [1, 0.85, 0.95])
  add(new THREE.BoxGeometry(0.95, 0.85, 0.9), 1, [1.65, 1.15, 0])
  add(new THREE.ConeGeometry(0.1, 0.45, 5), 2, [1.7, 1.72, 0.4], [0.6, 0, 0.3]); add(new THREE.ConeGeometry(0.1, 0.45, 5), 2, [1.7, 1.72, -0.4], [-0.6, 0, 0.3])
  for (const [x, z] of [[0.9, 0.4], [0.9, -0.4], [-0.9, 0.4], [-0.9, -0.4]] as [number, number][]) add(new THREE.CylinderGeometry(0.16, 0.13, 0.9, 5), 1, [x, 0.45, z])
  add(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 4), 1, [-1.4, 1.1, 0])
  return mergePerMaterial(parts, BUF_MATS.length)
}
// ---------- Alligators ----------
// A few alligators in the Florida swamps: a long body, a blunt head, a tapering tail and four legs.
const GATOR_MATS = [std('#3f4a2c'), std('#2c3420'), std('#59613c')]
function gatorGeo() {
  const parts: Part[] = []; const add = mk(parts)
  add(new THREE.BoxGeometry(4.4, 0.7, 1.1), 0, [0, 0.55, 0])            // body
  add(new THREE.BoxGeometry(1.3, 0.5, 0.8), 0, [2.6, 0.62, 0])          // head
  add(new THREE.ConeGeometry(0.55, 3.2, 6), 1, [-3.2, 0.45, 0], [0, 0, Math.PI / 2]) // tail
  for (const [x, z] of [[1.5, 0.55], [1.5, -0.55], [-1.3, 0.55], [-1.3, -0.55]] as [number, number][])
    add(new THREE.BoxGeometry(0.8, 0.35, 0.3), 2, [x, 0.2, z])          // legs
  add(new THREE.BoxGeometry(0.9, 0.12, 0.5), 1, [2.9, 0.85, 0])          // brow ridge
  return mergePerMaterial(parts, GATOR_MATS.length)
}

/** Alligators in the Florida wetlands: on land, near the shore, never inside a colony. */
function gatorSpots() {
  const rand = mulberry32(2307)
  const out: [number, number, number][] = []
  const want = 7
  for (let k = 0; k < 40000 && out.length < want; k++) {
    const u = 0.42 + rand() * 0.16, v = 0.845 + rand() * 0.085
    if (!isLandAt(u, v)) continue
    const inland = inlandAt(u, v)
    if (inland < 1.5 || inland > 12) continue
    if (colonyIndexAt(u, v) >= 0) continue
    const [x, z] = toWorld(u, v)
    if (out.some(([px, , pz]) => Math.hypot(px - x, pz - z) < 14)) continue
    out.push([x, rand() * Math.PI * 2, z])
  }
  return out
}

// ---------- Ships ----------
const SHIP_MATS = [std('#2b2e3a'), std('#6b4a2c'), std('#e9e0c4', 0.95), std('#9a2f2a'), std('#3a2a1c'), std('#c9b27a')]
// 0 navy hull, 1 merchant hull/deck, 2 sails, 3 red stripe/flag, 4 mast, 5 trim
function shipGeo(navy: boolean) {
  const parts: Part[] = []; const add = mk(parts)
  const hullMat = navy ? 0 : 1
  const hull = new THREE.CylinderGeometry(1.5, 0.9, 1, 6, 1) // low-poly hull cross-section
  add(hull, hullMat, [0, 0.4, 0], [0, 0, 0], [1.0, 1.0, 3.6])
  add(new THREE.BoxGeometry(2.6, 0.1, 7.6), 5, [0, 0.9, 0])
  if (navy) add(new THREE.BoxGeometry(2.7, 0.18, 7.0), 3, [0, 0.55, 0])
  const masts = navy ? [-2.2, 0, 2.2] : [-1.4, 1.4]
  const sh = navy ? 5.2 : 4.2
  for (const z of masts) {
    add(new THREE.CylinderGeometry(0.08, 0.1, sh + 1, 5), 4, [0, (sh + 1) / 2 + 0.8, z])
    // sails are HOISTED: square sails across the mast and a fore-and-aft sail along the hull, so
    // the canvas reads full from any bearing (never a bare mast)
    add(new THREE.BoxGeometry(2.6, sh * 0.5, 0.08), 2, [0, 0.8 + sh * 0.62, z + 0.12])
    add(new THREE.BoxGeometry(1.9, sh * 0.34, 0.08), 2, [0, 0.8 + sh * 1.0, z + 0.12])
    add(new THREE.BoxGeometry(0.07, sh * 0.8, 2.1), 2, [0.12, 0.8 + sh * 0.58, z - 0.1])
    add(new THREE.CylinderGeometry(0.05, 0.05, 2.7, 4), 4, [0, 0.8 + sh * 0.38, z + 0.12], [0, 0, Math.PI / 2])
    add(new THREE.CylinderGeometry(0.05, 0.05, 2.0, 4), 4, [0, 0.8 + sh * 0.84, z + 0.12], [0, 0, Math.PI / 2])
  }
  add(new THREE.BoxGeometry(0.06, 0.5, 0.8), 3, [0, sh + 1.4, masts[masts.length - 1]])
  add(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 4), 4, [0, 1.4, -4.2], [Math.PI / 2 - 0.35, 0, 0])
  return mergePerMaterial(parts, SHIP_MATS.length)
}

function useInstances(geos: THREE.BufferGeometry[], mats: THREE.Material[], matrices: THREE.Matrix4[], shadow = true) {
  return geos.map((g, m) => (
    <instancedMesh key={m} args={[g, mats[m], matrices.length]} castShadow={shadow} frustumCulled={false}
      ref={(mesh) => { if (!mesh) return; matrices.forEach((mx, i) => mesh.setMatrixAt(i, mx)); mesh.instanceMatrix.needsUpdate = true }} />
  ))
}

// Natives and buffalo mill about the "British Territory" strip (britRibbon.ts, the same strip the label, forest and
// peaks use, so the forest clearance matches) and a few are scattered across the far west. None stand inside a colony.
const N_STRIP = 16, B_STRIP = 12, N_FAR = 7, B_FAR = 9
function frontierSpots() {
  const rand = mulberry32(1776)
  const R = britRibbon()
  const natives: [number, number, number][] = [], buffalo: [number, number, number][] = []
  const all: [number, number, number][] = []
  // The territory lettering is kept clear: nobody stands on the words.
  const territory = territoryWords()
  const okAt = (x: number, z: number, d: number) => {
    const [u, v] = toSheet(x, z)
    if (u < -0.6 || v < 0.05 || v > 0.84 || colonyIndexAt(u, v) >= 0) return false
    if (u >= 0 && (!isLandAt(u, v) || inlandAt(u, v) < 8)) return false
    if (!clearOfTerritory(x, z, territory, 8)) return false
    return all.every(([px, , pz]) => Math.hypot(px - x, pz - z) > d)
  }
  const put = (list: [number, number, number][], x: number, z: number) => { const r: [number, number, number] = [x, rand() * Math.PI * 2, z]; list.push(r); all.push(r) }
  // strip: random points inside the ribbon rectangle (milling around the lettering), buffalo in small herds
  let tries = 0
  while ((natives.length < N_STRIP || buffalo.length < B_STRIP) && tries++ < 40000) {
    const s = (rand() - 0.5) * R.len, t = (rand() - 0.5) * R.half * 2.2
    const x = R.cx + R.dx * s + R.nx * t, z = R.cz + R.dz * s + R.nz * t
    if (!okAt(x, z, 9)) continue
    if (buffalo.length < B_STRIP && (natives.length >= N_STRIP || rand() < 0.42)) {
      put(buffalo, x, z)
      for (let j = 0; j < 2 && buffalo.length < B_STRIP; j++) {
        const a = rand() * 6.28, d = 6 + rand() * 3, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d
        if (okAt(bx, bz, 5)) put(buffalo, bx, bz)
      }
    } else if (natives.length < N_STRIP) put(natives, x, z)
  }
  // far west (left of the sheet's British Territory): wide scatter
  let nf = 0, bf = 0
  for (let k = 0; k < 40000 && (nf < N_FAR || bf < B_FAR); k++) {
    const u = -0.25 + rand() * 0.45, v = 0.2 + rand() * 0.6
    const [x, z] = toWorld(u, v)
    if (inBritRibbon(x, z, 6) || !okAt(x, z, 26)) continue
    if (heightAtXZ(x, z) < 0.5) continue
    if (bf < B_FAR && (nf >= N_FAR || rand() < 0.4)) { put(buffalo, x, z); bf++ } else if (nf < N_FAR) { put(natives, x, z); nf++ }
  }
  return { natives, buffalo }
}

/** Ships anchor off the Atlantic coast; the extra ones cruise off South Carolina and Georgia. Every ship has all sails hoisted. */
function shipSpots() {
  const rand = mulberry32(1607)
  const out: { x: number; z: number; navy: boolean; phase: number; ax: number; az: number }[] = []
  const tryAdd = (u0: number, u1: number, v0: number, v1: number, want: number, minOff: number, gap: number) => {
    const target = out.length + want
    for (let k = 0; k < 20000 && out.length < target; k++) {
      const u = u0 + rand() * (u1 - u0), v = v0 + rand() * (v1 - v0)
      if (offshoreAt(u, v) < minOff) continue
      const [x, z] = toWorld(u, v)
      if (out.some((s) => Math.hypot(s.x - x, s.z - z) < gap)) continue
      out.push({ x, z, navy: out.length % 3 === 0, phase: rand() * 6.28, ax: 6 + rand() * 5, az: 5 + rand() * 5 })
    }
  }
  tryAdd(0.62, 0.92, 0.34, 0.70, 11, 22, 30) // the original fleet
  tryAdd(0.44, 0.75, 0.66, 0.84, 7, 14, 24) // off South Carolina and Georgia
  // Gulf of Mexico: two ships west of and below the "GULF OF MEXICO" words (label anchored at u 0.30, v 0.90).
  // The ranges are open Gulf water inside the camera's reach (the left pan limit stops around u 0.27).
  tryAdd(0.265, 0.30, 0.905, 0.925, 1, 8, 25)
  tryAdd(0.30, 0.36, 0.94, 0.965, 1, 8, 25)
  return out
}

export default function Props() {
  const data = useMemo(() => {
    const { natives, buffalo } = frontierSpots()
    const d = new THREE.Object3D()
    const place = (list: [number, number, number][], s: number) => list.map(([x, yaw, z]) => {
      d.position.set(x, heightAtXZ(x, z) - 0.05, z); d.rotation.set(0, yaw, 0); d.scale.setScalar(s); d.updateMatrix(); return d.matrix.clone()
    })
    return {
      natGeo: nativeGeo(), bufGeo: buffaloGeo(), navyGeo: shipGeo(true), merGeo: shipGeo(false),
      natAnchors: natives, bufAnchors: buffalo, ships: shipSpots(),
      gatGeo: gatorGeo(), gatM: place(gatorSpots(), 1.1),
    }
  }, [])
  const navy = data.ships.filter((s) => s.navy), mer = data.ships.filter((s) => !s.navy)
  const navyRefs = useRef<(THREE.InstancedMesh | null)[]>([]), merRefs = useRef<(THREE.InstancedMesh | null)[]>([])
  const natRefs = useRef<(THREE.InstancedMesh | null)[]>([]), bufRefs = useRef<(THREE.InstancedMesh | null)[]>([])
  const tmp = useMemo(() => ({ o: new THREE.Object3D() }), [])
  const W = 0.045 // drift angular speed: one slow lap takes ~2.3 minutes
  const WALK = 0.12 // the frontier folk and the buffalo wander more briskly than the ships drift
  useFrame((st) => {
    const t = st.clock.elapsedTime
    const upd = (refs: (THREE.InstancedMesh | null)[], list: typeof navy) => {
      for (const mesh of refs) {
        if (!mesh) continue
        list.forEach((s, i) => {
          const o = tmp.o, a = t * W + s.phase
          // slow Lissajous drift around its anchor; the bow (-z) points along the velocity
          const vx = s.ax * W * Math.cos(a), vz = -s.az * W * 0.7 * Math.sin(a * 0.7)
          o.position.set(s.x + s.ax * Math.sin(a), WATER_Y + 0.15 + Math.sin(t * 0.9 + s.phase) * 0.12, s.z + s.az * Math.cos(a * 0.7))
          o.rotation.set(Math.sin(t * 0.7 + s.phase) * 0.03, Math.atan2(-vx, -vz), Math.sin(t * 0.8 + s.phase * 1.3) * 0.05)
          o.scale.setScalar(0.9)
          o.updateMatrix(); mesh.setMatrixAt(i, o.matrix)
        })
        mesh.instanceMatrix.needsUpdate = true
      }
    }
    upd(navyRefs.current, navy); upd(merRefs.current, mer)
    // The Native Americans and the buffalo wander around their anchor instead of standing still:
    // a small lazy circle, facing the way they are moving.
    const wander = (refs: (THREE.InstancedMesh | null)[], list: [number, number, number][], scale: number) => {
      list.forEach(([ax, , az], i) => {
        const o = tmp.o
        const ph = (ax * 0.37 + az * 0.11) % 6.28
        const a = t * WALK + ph
        const rad = 3.5 + ((Math.abs(ax * 13.7) % 4) + 1)
        const px = ax + Math.cos(a) * rad
        const pz = az + Math.sin(a * 0.8) * rad * 0.6
        const vx = -Math.sin(a) * rad
        const vz = Math.cos(a * 0.8) * rad * 0.48
        o.position.set(px, heightAtXZ(px, pz) - 0.05, pz)
        o.rotation.set(0, Math.atan2(vx, vz) + Math.PI, 0)
        o.scale.setScalar(scale)
        o.updateMatrix()
        for (const mesh of refs) if (mesh) mesh.setMatrixAt(i, o.matrix)
      })
      for (const mesh of refs) if (mesh) mesh.instanceMatrix.needsUpdate = true
    }
    wander(natRefs.current, data.natAnchors, 1.5)
    wander(bufRefs.current, data.bufAnchors, 1.5)
  })
  return (
    <group>
      {data.natGeo.map((g, m) => <instancedMesh key={'na' + m} ref={(r) => { natRefs.current[m] = r }} args={[g, NAT_MATS[m], data.natAnchors.length]} castShadow frustumCulled={false} />)}
      {data.bufGeo.map((g, m) => <instancedMesh key={'bf' + m} ref={(r) => { bufRefs.current[m] = r }} args={[g, BUF_MATS[m], data.bufAnchors.length]} castShadow frustumCulled={false} />)}
      {useInstances(data.gatGeo, GATOR_MATS, data.gatM)}
      {data.navyGeo.map((g, m) => <instancedMesh key={'n' + m} ref={(r) => { navyRefs.current[m] = r }} args={[g, SHIP_MATS[m], navy.length]} castShadow frustumCulled={false} />)}
      {data.merGeo.map((g, m) => <instancedMesh key={'m' + m} ref={(r) => { merRefs.current[m] = r }} args={[g, SHIP_MATS[m], mer.length]} castShadow frustumCulled={false} />)}
    </group>
  )
}
void COLONIES
