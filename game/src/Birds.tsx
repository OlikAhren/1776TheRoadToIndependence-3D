// Birds circling over the map: a dark blue flock and a dark red one, spread evenly across the
// sheet. Each bird is a body with a head, a beak and a tail, plus two wings that beat up and down,
// so it reads as a bird from above rather than a flat kite.
import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { heightAtXZ, toWorld } from './terrain'

const BIRD_SCALE = 0.8625 // 50% bigger than the half-size birds
const HOME_COLS = 10, HOME_ROWS = 7 // 70 homes in all: 35 dark blue birds and 35 dark red ones

/** Home points for the flock: an even grid over the whole sheet, with a little jitter. */
function makeHomes(): [number, number][] {
  const out: [number, number][] = []
  const rand = mulberry32(17760704)
  for (let row = 0; row < HOME_ROWS; row++) {
    const v = 0.12 + (row / (HOME_ROWS - 1)) * 0.80
    for (let col = 0; col < HOME_COLS; col++) {
      const u = 0.06 + (col / (HOME_COLS - 1)) * 0.92
      out.push([u + (rand() - 0.5) * 0.03, v + (rand() - 0.5) * 0.04])
    }
  }
  return out
}

/** Body, head, beak and tail, merged into one geometry (the bird flies towards +x). */
function makeBodyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const body = new THREE.CapsuleGeometry(0.17, 1.15, 4, 8)
  body.rotateZ(Math.PI / 2) // lie the capsule along x
  body.translate(-0.1, 0, 0)
  parts.push(body)
  const head = new THREE.SphereGeometry(0.19, 8, 6)
  head.translate(0.82, 0.06, 0)
  parts.push(head)
  const beak = new THREE.ConeGeometry(0.07, 0.42, 5)
  beak.rotateZ(-Math.PI / 2)
  beak.translate(1.15, 0.04, 0)
  parts.push(beak)
  const tail = new THREE.ConeGeometry(0.3, 0.85, 4)
  tail.rotateZ(Math.PI / 2)
  tail.scale(0.25, 1, 1.2)
  tail.translate(-1.05, 0.02, 0)
  parts.push(tail)
  // Merge by hand (all parts keep their own normals).
  let total = 0
  for (const g of parts) total += g.attributes.position.count
  const pos = new Float32Array(total * 3)
  const nrm = new Float32Array(total * 3)
  let o = 0
  for (const g of parts) {
    if (!g.attributes.normal) g.computeVertexNormals()
    pos.set(g.attributes.position.array as Float32Array, o * 3)
    nrm.set(g.attributes.normal.array as Float32Array, o * 3)
    o += g.attributes.position.count
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  return out
}

/** One wing: a swept-back shape in the xz plane, hinged at the origin so it can beat up and down. */
function makeWingGeometry(mirror: boolean): THREE.BufferGeometry {
  const s = mirror ? -1 : 1
  // A slim, swept-back wing: narrow at the shoulder, tapering to a point behind the body.
  const pts: [number, number][] = [
    [0.5, 0], [0.1, 0.5], [-0.45, 0.78], [-0.95, 0.55], [-0.3, 0.02],
  ]
  const tris = [[0, 1, 2], [0, 2, 3], [0, 3, 4]]
  const v: number[] = []
  for (const t of tris) for (const i of t) v.push(pts[i][0], 0, pts[i][1] * s)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.computeVertexNormals()
  return g
}

interface Bird {
  x: number
  z: number
  radius: number
  speed: number
  phase: number
  height: number
  flap: number
  flapPhase: number
}

function makeBirds(homes: [number, number][], seed: number): Bird[] {
  const rand = mulberry32(seed)
  return homes.map(([u, v]) => {
    const [x, z] = toWorld(u, v)
    return {
      x, z,
      radius: 9 + rand() * 15,
      speed: 0.05 + rand() * 0.05,
      phase: rand() * Math.PI * 2,
      height: 14 + rand() * 10,
      flap: 3.4 + rand() * 1.6,
      flapPhase: rand() * Math.PI * 2,
    }
  })
}

/** One colour of bird: body plus two beating wings, all instanced. */
function Flock({ birds, color, bodyGeo, wingGeo, wingGeoL }: {
  birds: Bird[]
  color: string
  bodyGeo: THREE.BufferGeometry
  wingGeo: THREE.BufferGeometry
  wingGeoL: THREE.BufferGeometry
}) {
  const bodyRef = useRef<THREE.InstancedMesh>(null)
  const wingRef = useRef<THREE.InstancedMesh>(null)
  const wingLRef = useRef<THREE.InstancedMesh>(null)
  const body = useMemo(() => new THREE.Object3D(), [])
  const wing = useMemo(() => new THREE.Object3D(), [])
  const wingL = useMemo(() => new THREE.Object3D(), [])
  const bodyM = useMemo(() => new THREE.Matrix4(), [])

  useFrame((s) => {
    const bm = bodyRef.current, wm = wingRef.current, wlm = wingLRef.current
    if (!bm || !wm || !wlm) return
    const t = s.clock.elapsedTime
    birds.forEach((b, i) => {
      const a = t * b.speed + b.phase
      const x = b.x + Math.cos(a) * b.radius
      const z = b.z + Math.sin(a * 0.8) * b.radius * 0.7
      const y = heightAtXZ(x, z) + b.height + Math.sin(t * 0.7 + b.phase) * 1.6
      body.position.set(x, y, z)
      body.rotation.set(0, -a + Math.PI / 2, Math.sin(t * 0.6 + b.phase) * 0.12)
      body.scale.setScalar(BIRD_SCALE)
      body.updateMatrix()
      bodyM.copy(body.matrix)
      bm.setMatrixAt(i, bodyM)

      // The wings beat about the shoulder: a gentle flap, mirrored on the two sides.
      const beat = Math.sin(t * b.flap + b.flapPhase) * 0.42
      wing.position.set(0.05, 0.06, 0.12)
      wing.rotation.set(beat, 0, 0)
      wing.scale.setScalar(BIRD_SCALE)
      wing.updateMatrix()
      wm.setMatrixAt(i, bodyM.clone().multiply(wing.matrix))

      wingL.position.set(0.05, 0.06, -0.12)
      wingL.rotation.set(-beat, 0, 0)
      wingL.scale.setScalar(BIRD_SCALE)
      wingL.updateMatrix()
      wlm.setMatrixAt(i, bodyM.clone().multiply(wingL.matrix))
    })
    bm.instanceMatrix.needsUpdate = true
    wm.instanceMatrix.needsUpdate = true
    wlm.instanceMatrix.needsUpdate = true
  })

  const mat = <meshStandardMaterial color={color} roughness={0.8} metalness={0} side={THREE.DoubleSide} flatShading />

  return (
    <group>
      <instancedMesh ref={bodyRef} args={[bodyGeo, undefined, birds.length]} frustumCulled={false} castShadow>{mat}</instancedMesh>
      <instancedMesh ref={wingRef} args={[wingGeo, undefined, birds.length]} frustumCulled={false} castShadow>{mat}</instancedMesh>
      <instancedMesh ref={wingLRef} args={[wingGeoL, undefined, birds.length]} frustumCulled={false} castShadow>{mat}</instancedMesh>
    </group>
  )
}

export default function Birds() {
  const { bodyGeo, wingGeo, wingGeoL, blue, red } = useMemo(() => {
    const homes = makeHomes()
    // The flock alternates blue and red, so both colours are spread evenly over the map.
    const blueHomes = homes.filter((_, i) => i % 2 === 0)
    const redHomes = homes.filter((_, i) => i % 2 === 1)
    return {
      bodyGeo: makeBodyGeometry(), wingGeo: makeWingGeometry(false), wingGeoL: makeWingGeometry(true),
      blue: makeBirds(blueHomes, 17760704), red: makeBirds(redHomes, 991177),
    }
  }, [])

  return (
    <group>
      <Flock birds={blue} color="#1d2b49" bodyGeo={bodyGeo} wingGeo={wingGeo} wingGeoL={wingGeoL} />
      <Flock birds={red} color="#6b1f24" bodyGeo={bodyGeo} wingGeo={wingGeo} wingGeoL={wingGeoL} />
    </group>
  )
}

// Small local RNG so the flock is identical on every load.
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
