// A postal rider: a horseman carrying the mail between two colonies.
// The rider follows a route on the map, and the whole party bobs and rocks as
// it travels.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { toWorld } from './terrain'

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

  g.userData.legs = legs
  return g
}

export default function PostalRider({ route }: { route: [number, number][] }) {
  const holder = useRef<THREE.Group>(null)
  const horse = useMemo(() => makeHorse(), [])
  const curve = useMemo(() => {
    const pts = route.map(([u, v]) => {
      const [wx, wz] = toWorld(u, v)
      return new THREE.Vector3(wx, 0, wz)
    })
    return new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.4)
  }, [route])

  useFrame((state) => {
    const g = holder.current
    if (!g) return
    const t = (state.clock.elapsedTime * 0.018) % 1
    const p = curve.getPointAt(t)
    const tangent = curve.getTangentAt(t)
    g.position.copy(p)
    // Face along the route.
    g.rotation.y = Math.atan2(tangent.x, tangent.z)
    // Bob and rock with the stride.
    const stride = state.clock.elapsedTime * 7
    g.position.y += Math.abs(Math.sin(stride)) * 0.16
    g.rotation.z = Math.sin(stride) * 0.035
    const legs = horse.userData.legs as THREE.Mesh[]
    legs.forEach((leg, i) => {
      const phase = i % 2 === 0 ? 0 : Math.PI
      leg.rotation.x = Math.sin(stride + phase) * 0.6
    })
  })

  return (
    <group ref={holder}>
      <group scale={0.55}>
        <primitive object={horse} />
      </group>
    </group>
  )
}
