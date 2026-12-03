// Frontier props and shipping: Native Americans and buffalo on the western frontier (east of the
// range, in New York / Pennsylvania / Virginia) and British naval + merchant ships off the Atlantic
// coast. Low-poly primitives, merged per material and instanced, so each group is a few draw calls.
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { COLONIES } from './mapGeometry'
import { toWorld, heightAt, isLandAt, inlandAt, offshoreAt, colonyIndexAt, ridgeUAt, mulberry32, WATER_Y, COLONY_SHAPES } from './terrain'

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
    add(new THREE.BoxGeometry(2.6, sh * 0.5, 0.08), 2, [0, 0.8 + sh * 0.35, z + 0.12])
    add(new THREE.BoxGeometry(1.9, sh * 0.34, 0.08), 2, [0, 0.8 + sh * 0.85, z + 0.12])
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

const FRONTIER = new Set(['New York', 'Pennsylvania', 'Virginia'])
function frontierSpots() {
  const rand = mulberry32(1776)
  const names = COLONY_SHAPES.map((c) => c.name)
  const natives: [number, number, number][] = [], buffalo: [number, number, number][] = []
  const clear = (list: [number, number, number][], x: number, z: number, d: number) => list.every(([px, , pz]) => Math.hypot(px - x, pz - z) > d)
  for (let k = 0; k < 40000 && (natives.length < 10 || buffalo.length < 8); k++) {
    const v = 0.3 + rand() * 0.33
    const u = ridgeUAt(v) + 0.005 + rand() * 0.09 // just east of the crest
    if (!isLandAt(u, v) || inlandAt(u, v) < 8) continue
    const ci = colonyIndexAt(u, v)
    if (ci < 0 || !FRONTIER.has(names[ci])) continue
    const [x, z] = toWorld(u, v)
    const all = [...natives, ...buffalo]
    if (!clear(all, x, z, 9)) continue
    const rec: [number, number, number] = [x, rand() * Math.PI * 2, z]
    if (buffalo.length < 8 && (natives.length >= 10 || rand() < 0.45)) {
      // buffalo graze in loose herds: one anchor + two followers
      buffalo.push(rec)
      for (let j = 0; j < 2 && buffalo.length < 8; j++) {
        const a = rand() * 6.28, d = 6 + rand() * 3
        const bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d
        const [bu, bv] = [bx / 310 + 0.5, bz / 726 + 0.5]
        if (isLandAt(bu, bv) && inlandAt(bu, bv) > 5) buffalo.push([bx, rand() * 6.28, bz])
      }
    } else if (natives.length < 10) natives.push(rec)
  }
  return { natives, buffalo }
}

function shipSpots() {
  const rand = mulberry32(1607)
  const out: { x: number; z: number; yaw: number; navy: boolean; phase: number }[] = []
  for (let k = 0; k < 20000 && out.length < 11; k++) {
    const u = 0.62 + rand() * 0.3, v = 0.34 + rand() * 0.36
    if (offshoreAt(u, v) < 22) continue
    const [x, z] = toWorld(u, v)
    if (out.some((s) => Math.hypot(s.x - x, s.z - z) < 30)) continue
    out.push({ x, z, yaw: Math.PI / 2 + (rand() - 0.5) * 1.2 + (rand() < 0.5 ? 0 : Math.PI), navy: out.length % 3 === 0, phase: rand() * 6 })
  }
  return out
}

export default function Props() {
  const data = useMemo(() => {
    const { natives, buffalo } = frontierSpots()
    const d = new THREE.Object3D()
    const place = (list: [number, number, number][], s: number) => list.map(([x, yaw, z]) => {
      d.position.set(x, heightAt(x / 310 + 0.5, z / 726 + 0.5) - 0.05, z); d.rotation.set(0, yaw, 0); d.scale.setScalar(s); d.updateMatrix(); return d.matrix.clone()
    })
    return {
      natGeo: nativeGeo(), bufGeo: buffaloGeo(), navyGeo: shipGeo(true), merGeo: shipGeo(false),
      natM: place(natives, 1.5), bufM: place(buffalo, 1.5), ships: shipSpots(),
    }
  }, [])
  const navy = data.ships.filter((s) => s.navy), mer = data.ships.filter((s) => !s.navy)
  const navyRefs = useRef<(THREE.InstancedMesh | null)[]>([]), merRefs = useRef<(THREE.InstancedMesh | null)[]>([])
  const tmp = useMemo(() => ({ o: new THREE.Object3D() }), [])
  useFrame((st) => {
    const t = st.clock.elapsedTime
    const upd = (refs: (THREE.InstancedMesh | null)[], list: typeof navy) => {
      for (const mesh of refs) {
        if (!mesh) continue
        list.forEach((s, i) => {
          const o = tmp.o
          o.position.set(s.x, WATER_Y + 0.15 + Math.sin(t * 0.9 + s.phase) * 0.12, s.z)
          o.rotation.set(Math.sin(t * 0.7 + s.phase) * 0.03, s.yaw, Math.sin(t * 0.8 + s.phase * 1.3) * 0.05)
          o.scale.setScalar(0.9)
          o.updateMatrix(); mesh.setMatrixAt(i, o.matrix)
        })
        mesh.instanceMatrix.needsUpdate = true
      }
    }
    upd(navyRefs.current, navy); upd(merRefs.current, mer)
  })
  return (
    <group>
      {useInstances(data.natGeo, NAT_MATS, data.natM)}
      {useInstances(data.bufGeo, BUF_MATS, data.bufM)}
      {data.navyGeo.map((g, m) => <instancedMesh key={'n' + m} ref={(r) => { navyRefs.current[m] = r }} args={[g, SHIP_MATS[m], navy.length]} castShadow frustumCulled={false} />)}
      {data.merGeo.map((g, m) => <instancedMesh key={'m' + m} ref={(r) => { merRefs.current[m] = r }} args={[g, SHIP_MATS[m], mer.length]} castShadow frustumCulled={false} />)}
    </group>
  )
}
void COLONIES
