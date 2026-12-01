// Postal riders: stationary horsemen scattered inside colony borders. They do not
// move on their own. A future "send rider to colony X" order can be passed in via
// the optional `orders` prop (see RiderOrder); for now it is intentionally unused.
import { useMemo } from 'react'
import * as THREE from 'three'
import { COLONIES } from './mapData'
import { heightAt, isLandAt, pointInPolygon, toWorld } from './terrain'

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Future hook: ride rider `riderIndex` to the capital of `toColony`. Not acted on yet. */
export interface RiderOrder { riderIndex: number; toColony: string }

const RIDER_COLONIES = ['Massachusetts', 'New York', 'Pennsylvania', 'Virginia', 'North Carolina', 'Georgia']

/** A low-poly horse and rider, built from primitives. */
function makeHorse(): THREE.Group {
  const g = new THREE.Group()
  const horse = new THREE.MeshStandardMaterial({ color: '#6b4a2c', roughness: 0.85 })
  const dark = new THREE.MeshStandardMaterial({ color: '#3a2a1c', roughness: 0.9 })
  const cloth = new THREE.MeshStandardMaterial({ color: '#2f4858', roughness: 0.9 })

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 1.7, 4, 10), horse)
  body.rotation.z = Math.PI / 2
  body.position.y = 1.5
  body.castShadow = true
  g.add(body)

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 1.1, 8), horse)
  neck.position.set(1.15, 2.0, 0)
  neck.rotation.z = -0.5
  neck.castShadow = true
  g.add(neck)

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.42, 0.36), horse)
  head.position.set(1.65, 2.35, 0)
  head.castShadow = true
  g.add(head)

  const legGeo = new THREE.CylinderGeometry(0.13, 0.1, 1.35, 6)
  const legs: THREE.Mesh[] = []
  for (const [x, z] of [[0.62, 0.34], [0.62, -0.34], [-0.62, 0.34], [-0.62, -0.34]] as [number, number][]) {
    const leg = new THREE.Mesh(legGeo, dark)
    leg.position.set(x, 0.72, z)
    leg.castShadow = true
    g.add(leg)
    legs.push(leg)
  }

  // Rider
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.62, 3, 8), cloth)
  torso.position.set(-0.05, 2.55, 0)
  torso.castShadow = true
  g.add(torso)
  const headR = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), new THREE.MeshStandardMaterial({ color: '#c8a27a', roughness: 0.9 }))
  headR.position.set(0.02, 3.15, 0)
  headR.castShadow = true
  g.add(headR)
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.1, 10), dark)
  hat.position.set(0.02, 3.38, 0)
  g.add(hat)

  // Mailbag
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.3), new THREE.MeshStandardMaterial({ color: '#8a5a2b', roughness: 0.85 }))
  bag.position.set(-0.5, 2.25, 0.42)
  bag.castShadow = true
  g.add(bag)

    return g
}


/** Rejection-sample a point inside a colony polygon, on land, with a small margin from the border. */
function pickPoint(name: string, rand: () => number): [number, number] {
  const pts = COLONIES[name].points
  const us = pts.map((p) => p[0]), vs = pts.map((p) => p[1])
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs)
  const m = 0.012 // keep clear of the coast / border so a rider never stands on the cliff edge
  for (let k = 0; k < 2000; k++) {
    const u = u0 + rand() * (u1 - u0)
    const v = v0 + rand() * (v1 - v0)
    if (!pointInPolygon(u, v, pts)) continue
    if (!pointInPolygon(u + m, v, pts) || !pointInPolygon(u - m, v, pts) ||
        !pointInPolygon(u, v + m, pts) || !pointInPolygon(u, v - m, pts)) continue
    if (!isLandAt(u, v) || !isLandAt(u + m, v)) continue
    return [u, v]
  }
  return COLONIES[name].capital
}

export default function Riders({ orders: _orders }: { orders?: RiderOrder[] }) {
  const riders = useMemo(() => {
    const rand = mulberry32(7761)
    return RIDER_COLONIES.map((name) => {
      const [u, v] = pickPoint(name, rand)
      const [wx, wz] = toWorld(u, v)
      return { name, pos: [wx, heightAt(u, v), wz] as [number, number, number], yaw: rand() * Math.PI * 2, horse: makeHorse() }
    })
  }, [])

  return (
    <group>
      {riders.map((r) => (
        <group key={r.name} position={r.pos} rotation={[0, r.yaw, 0]}>
          <group scale={0.75}>
            <primitive object={r.horse} />
          </group>
        </group>
      ))}
    </group>
  )
}
