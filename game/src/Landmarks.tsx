// The working country: fields, mills, a lighthouse and a fishing boat.
//
// Each place is a small group of meshes placed by sheet coordinates, so the owner can ask for a
// mill in "the upper part of New York" and it lands where New York is on the map.
import * as THREE from 'three'
import { useMemo } from 'react'
import { heightAtXZ, toWorld, isLandAt, WATER_Y } from './terrain'

const GREEN = '#6f9a3f'
const GOLD = '#c9a53a'
const DARK_GREEN = '#3f6b34'
const BROWN = '#6b4a2c'
const DARK = '#3a2a22'
const BRICK = '#8a4b38'
const STONE = '#b9b2a2'
const WHITE = '#efe4c8'
const RED = '#9a2f2a'
const METAL = '#3a3a42'

/** A field of crops: rows of stalks, each a stem with a head. */
function CropField({ u, v, rows, cols, kind }: { u: number; v: number; rows: number; cols: number; kind: 'corn' | 'tobacco' | 'cotton' }) {
  const items = useMemo(() => {
    const out: { x: number; z: number; h: number; yaw: number; r: number }[] = []
    const [cx, cz] = toWorld(u, v)
    const stepX = 3.4, stepZ = 3.0
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = cx + (c - (cols - 1) / 2) * stepX
        const z = cz + (r - (rows - 1) / 2) * stepZ
        out.push({ x, z, h: heightAtXZ(x, z), yaw: (r % 2 ? 0.12 : -0.12), r: kind === 'cotton' ? 0.55 : 0.45 })
      }
    }
    return out
  }, [u, v, rows, cols, kind])
  return (
    <group>
      {items.map((it, i) => (
        <group key={i} position={[it.x, it.h, it.z]} rotation={[0, it.yaw, 0]}>
          {kind === 'corn' && (
            <>
              <mesh position={[0, 1.4, 0]} castShadow><boxGeometry args={[0.22, 2.8, 0.22]} /><meshStandardMaterial color={DARK_GREEN} roughness={0.9} /></mesh>
              <mesh position={[0, 2.9, 0]} castShadow><boxGeometry args={[0.3, 0.55, 0.3]} /><meshStandardMaterial color={GOLD} roughness={0.85} /></mesh>
              <mesh position={[0.45, 1.5, 0]} rotation={[0, 0, -0.5]}><planeGeometry args={[1.1, 0.6]} /><meshStandardMaterial color={GREEN} side={THREE.DoubleSide} roughness={0.9} /></mesh>
            </>
          )}
          {kind === 'tobacco' && (
            <>
              <mesh position={[0, 0.9, 0]} castShadow><boxGeometry args={[0.22, 1.8, 0.22]} /><meshStandardMaterial color={DARK_GREEN} roughness={0.9} /></mesh>
              <mesh position={[0, 1.4, 0.35]} rotation={[0.6, 0, 0]}><planeGeometry args={[1.3, 0.8]} /><meshStandardMaterial color={GREEN} side={THREE.DoubleSide} roughness={0.9} /></mesh>
              <mesh position={[0, 1.1, -0.35]} rotation={[-0.6, 0, 0]}><planeGeometry args={[1.3, 0.8]} /><meshStandardMaterial color={DARK_GREEN} side={THREE.DoubleSide} roughness={0.9} /></mesh>
            </>
          )}
          {kind === 'cotton' && (
            <>
              <mesh position={[0, 0.8, 0]} castShadow><boxGeometry args={[0.24, 1.6, 0.24]} /><meshStandardMaterial color={DARK_GREEN} roughness={0.9} /></mesh>
              <mesh position={[0, 1.8, 0]} castShadow><sphereGeometry args={[it.r, 7, 6]} /><meshStandardMaterial color={WHITE} roughness={0.95} /></mesh>
            </>
          )}
        </group>
      ))}
    </group>
  )
}

/** A small lighthouse on the coast, with a keeper's house. */
function Lighthouse({ u, v }: { u: number; v: number }) {
  const [x, z] = toWorld(u, v)
  const y = heightAtXZ(x, z)
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 5.5, 0]} castShadow><cylinderGeometry args={[1.0, 1.8, 11, 10]} /><meshStandardMaterial color={WHITE} roughness={0.85} /></mesh>
      <mesh position={[0, 8.4, 0]} castShadow><cylinderGeometry args={[1.02, 1.02, 2.2, 10]} /><meshStandardMaterial color={RED} roughness={0.85} /></mesh>
      <mesh position={[0, 11.4, 0]} castShadow><cylinderGeometry args={[1.35, 1.35, 0.7, 10]} /><meshStandardMaterial color={METAL} roughness={0.6} /></mesh>
      <mesh position={[0, 12.2, 0]}><sphereGeometry args={[0.7, 8, 6]} /><meshStandardMaterial color="#ffe9a8" emissive="#ffdd88" emissiveIntensity={0.6} roughness={0.3} /></mesh>
      <mesh position={[0, 13.0, 0]} castShadow><coneGeometry args={[1.4, 1.6, 10]} /><meshStandardMaterial color={RED} roughness={0.8} /></mesh>
      <mesh position={[5.5, 1.6, 2]} castShadow receiveShadow><boxGeometry args={[6, 3.2, 5]} /><meshStandardMaterial color={STONE} roughness={0.9} /></mesh>
      <mesh position={[5.5, 4.0, 2]} castShadow><boxGeometry args={[6.8, 1.6, 5.8]} /><meshStandardMaterial color={DARK} roughness={0.9} /></mesh>
    </group>
  )
}

/** A fishing boat and a shoal of fish, just off the coast. */
function FishingBoat({ u, v }: { u: number; v: number }) {
  const [x, z] = toWorld(u, v)
  const fish = useMemo(() => {
    const out: [number, number, number][] = []
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2
      out.push([Math.cos(a) * (7 + (i % 3) * 4), Math.sin(a) * (6 + (i % 2) * 5), 0.4 + (i % 2) * 0.3])
    }
    return out
  }, [])
  return (
    <group>
      <group position={[x, WATER_Y + 0.5, z]} rotation={[0, 0.6, 0]}>
        <mesh castShadow><boxGeometry args={[5.2, 1.5, 2.2]} /><meshStandardMaterial color={BROWN} roughness={0.85} /></mesh>
        <mesh position={[0, 0.9, 0]}><boxGeometry args={[4.4, 0.4, 1.8]} /><meshStandardMaterial color={RED} roughness={0.85} /></mesh>
        <mesh position={[-0.6, 3.2, 0]} castShadow><cylinderGeometry args={[0.16, 0.2, 5.4, 6]} /><meshStandardMaterial color={DARK} roughness={0.9} /></mesh>
        <mesh position={[-0.6, 3.6, 0]}><planeGeometry args={[3, 2.4]} /><meshStandardMaterial color={WHITE} side={THREE.DoubleSide} roughness={0.9} /></mesh>
      </group>
      {fish.map(([fx, fz, fy], i) => (
        <mesh key={i} position={[x + fx, WATER_Y + fy, z + fz]} rotation={[0, i, 0]}>
          <boxGeometry args={[1.5, 0.4, 0.5]} /><meshStandardMaterial color="#6f8fa8" roughness={0.6} />
        </mesh>
      ))}
    </group>
  )
}

/** A sawmill on the north woods: a mill house, a waterwheel and a stack of logs. */
function LoggingMill({ u, v }: { u: number; v: number }) {
  const [x, z] = toWorld(u, v)
  const y = heightAtXZ(x, z)
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 2.2, 0]} castShadow receiveShadow><boxGeometry args={[9, 4.4, 7]} /><meshStandardMaterial color={BROWN} roughness={0.9} /></mesh>
      <mesh position={[0, 5.2, 0]} castShadow><boxGeometry args={[10, 1.8, 8]} /><meshStandardMaterial color={DARK} roughness={0.9} /></mesh>
      <mesh position={[5.4, 2.2, 0]} rotation={[0, 0, 0]} castShadow><cylinderGeometry args={[2.4, 2.4, 0.7, 12]} /><meshStandardMaterial color={DARK} roughness={0.85} /></mesh>
      <mesh position={[5.4, 2.2, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.25, 0.25, 4.4, 8]} /><meshStandardMaterial color={BROWN} roughness={0.9} /></mesh>
      {[-2.5, -0.8, 0.9].map((lz, i) => (
        <mesh key={i} position={[-4.6, 0.55, lz]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.55, 0.55, 4.2, 8]} /><meshStandardMaterial color={BROWN} roughness={0.95} /></mesh>
      ))}
    </group>
  )
}

/** An industrial mill: a brick works with a tall chimney. */
function IndustrialMill({ u, v }: { u: number; v: number }) {
  const [x, z] = toWorld(u, v)
  const y = heightAtXZ(x, z)
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 4.5, 0]} castShadow receiveShadow><boxGeometry args={[11, 9, 8]} /><meshStandardMaterial color={BRICK} roughness={0.9} /></mesh>
      <mesh position={[0, 9.6, 0]} castShadow><boxGeometry args={[11.8, 1.2, 8.8]} /><meshStandardMaterial color={DARK} roughness={0.9} /></mesh>
      <mesh position={[-4, 13, -2]} castShadow><cylinderGeometry args={[1.0, 1.4, 17, 10]} /><meshStandardMaterial color={BRICK} roughness={0.95} /></mesh>
      <mesh position={[0, 4, 0]} castShadow><boxGeometry args={[12.2, 1.0, 0.6]} /><meshStandardMaterial color={STONE} roughness={0.9} /></mesh>
      <mesh position={[7.5, 1.8, 3]} castShadow receiveShadow><boxGeometry args={[6, 3.6, 5]} /><meshStandardMaterial color={STONE} roughness={0.9} /></mesh>
    </group>
  )
}

/** A cotton plantation: a big house with a columned front and the fields around it. */
function Plantation({ u, v }: { u: number; v: number }) {
  const [x, z] = toWorld(u, v)
  const y = heightAtXZ(x, z)
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 2.6, 0]} castShadow receiveShadow><boxGeometry args={[13, 5.2, 8]} /><meshStandardMaterial color={WHITE} roughness={0.9} /></mesh>
      <mesh position={[0, 5.9, 0]} castShadow><boxGeometry args={[14, 1.4, 9]} /><meshStandardMaterial color={DARK} roughness={0.9} /></mesh>
      <mesh position={[0, 3.2, 4.2]} castShadow><boxGeometry args={[14, 0.7, 0.7]} /><meshStandardMaterial color={WHITE} roughness={0.9} /></mesh>
      {[-5, -2.5, 0, 2.5, 5].map((px, i) => (
        <mesh key={i} position={[px, 1.6, 4.4]} castShadow><cylinderGeometry args={[0.35, 0.4, 3.2, 8]} /><meshStandardMaterial color={WHITE} roughness={0.9} /></mesh>
      ))}
    </group>
  )
}

export default function Landmarks() {
  // The fishing boat wants water; walk east from the lighthouse until the map runs out of land.
  const boat = useMemo(() => {
    for (let u = 0.74; u < 0.95; u += 0.005) {
      if (!isLandAt(u, 0.315)) return [u, 0.315] as [number, number]
    }
    return [0.78, 0.315] as [number, number]
  }, [])
  return (
    <group>
      {/* Corn below the teepee camp by the British Territory. */}
      <CropField u={0.240} v={0.615} rows={4} cols={7} kind="corn" />
      {/* A lighthouse north-east of New Hampshire, with a boat and fish offshore. */}
      <Lighthouse u={0.720} v={0.330} />
      <FishingBoat u={boat[0]} v={boat[1]} />
      {/* A sawmill in the north woods of New York. */}
      <LoggingMill u={0.600} v={0.380} />
      {/* An industrial mill in the west of Pennsylvania. */}
      <IndustrialMill u={0.440} v={0.470} />
      {/* Tobacco in the south-west of Virginia. */}
      <CropField u={0.420} v={0.552} rows={3} cols={5} kind="tobacco" />
      {/* A cotton plantation in the south of Georgia. */}
      <Plantation u={0.360} v={0.682} />
      <CropField u={0.325} v={0.690} rows={3} cols={5} kind="cotton" />
    </group>
  )
}
