// A few birds circling over the map. Each bird has a home point, a lazy circular path and a
// wing-flap roll; they are one InstancedMesh, so the whole flock costs a single draw call.
import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { heightAtXZ, toWorld, isLandAt, mulberry32 } from './terrain'

// Where the flock circles: over the Atlantic off New England, over Pennsylvania, over the
// Carolinas, over the Gulf and one over the southern colonies.
const HOMES: [number, number][] = [
  [0.78, 0.33], [0.60, 0.46], [0.55, 0.62], [0.36, 0.74], [0.45, 0.55], [0.70, 0.50], [0.30, 0.68],
]

/** A bird: two swept wings and a small body, built from flat triangles. */
function makeBirdGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  const v = new Float32Array([
    // left wing
    0, 0, 0, -1.5, 0.25, -1.1, -1.6, 0, 0.35,
    // right wing
    0, 0, 0, 1.6, 0, 0.35, 1.5, 0.25, 1.1,
    // body
    0, 0, 0, 0.9, 0, -0.55, -0.9, 0, 0.55,
  ])
  g.setAttribute('position', new THREE.BufferAttribute(v, 3))
  g.computeVertexNormals()
  return g
}

export default function Birds() {
  const { geometry, birds } = useMemo(() => {
    const rand = mulberry32(17760704)
    const list = HOMES.map(([u, v]) => {
      const [x, z] = toWorld(u, v)
      return {
        x, z,
        radius: 16 + rand() * 26,
        speed: 0.05 + rand() * 0.05,
        phase: rand() * Math.PI * 2,
        height: 16 + rand() * 10,
        flap: 5 + rand() * 3,
        yaw: rand() * Math.PI * 2,
      }
    })
    return { geometry: makeBirdGeometry(), birds: list }
  }, [])

  const ref = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useFrame((s) => {
    const mesh = ref.current
    if (!mesh) return
    const t = s.clock.elapsedTime
    birds.forEach((b, i) => {
      const a = t * b.speed + b.phase
      const x = b.x + Math.cos(a) * b.radius
      const z = b.z + Math.sin(a * 0.8) * b.radius * 0.7
      const y = heightAtXZ(x, z) + b.height + Math.sin(t * 0.7 + b.phase) * 1.6
      dummy.position.set(x, y, z)
      // Face the direction of travel and roll with the wing beat.
      dummy.rotation.set(0, -a + Math.PI / 2, Math.sin(t * b.flap + b.phase) * 0.35)
      dummy.scale.setScalar(1.6)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={ref} args={[geometry, undefined, birds.length]} frustumCulled={false} castShadow>
      <meshStandardMaterial color="#2b2b30" roughness={0.9} metalness={0} side={THREE.DoubleSide} flatShading />
    </instancedMesh>
  )
}

void isLandAt
