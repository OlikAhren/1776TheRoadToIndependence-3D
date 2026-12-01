// Colony markers and the Committee of Five's location.
//
// Markers are little banner poles like the reference screenshot: a carved
// post, a coloured pennant in the colony's regional colour, and a name plate.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { COLONIES, GROUPS } from './mapData'
import { toWorld } from './terrain'

const BANNER_LABELS: Record<string, string> = {
  'New Hampshire': 'New Hampshire', Massachusetts: 'Massachusetts', 'Rhode Island': 'Rhode Island',
  Connecticut: 'Connecticut', 'New York': 'New York', Pennsylvania: 'Pennsylvania',
  'New Jersey': 'New Jersey', Delaware: 'Delaware', Maryland: 'Maryland',
  Virginia: 'Virginia', 'North Carolina': 'North Carolina', 'South Carolina': 'South Carolina',
  Georgia: 'Georgia',
}

function makeLabelTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const pad = 26
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const font = 'bold 44px Georgia, serif'
  ctx.font = font
  const w = Math.ceil(ctx.measureText(text).width) + pad * 2
  const h = 76
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')!
  c.fillStyle = bg
  c.fillRect(0, 0, w, h)
  c.strokeStyle = 'rgba(40,26,12,0.85)'
  c.lineWidth = 4
  c.strokeRect(2, 2, w - 4, h - 4)
  c.font = font
  c.fillStyle = fg
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, w / 2, h / 2 + 2)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function Marker({ name, capital, group }: { name: string; capital: [number, number]; group: keyof typeof GROUPS }) {
  const groupInfo = GROUPS[group]
  const label = useMemo(
    () => makeLabelTexture(BANNER_LABELS[name] ?? name, groupInfo.color, groupInfo.labelColor),
    [name, groupInfo.color, groupInfo.labelColor],
  )
  const [wx, wz] = toWorld(capital[0], capital[1])
  const groupRef = useRef<THREE.Group>(null)
  useFrame((state) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.35 + wx) * 0.12
    }
  })
  const scale = 1.15
  return (
    <group position={[wx, 0, wz]}>
      <group ref={groupRef}>
        {/* post */}
        <mesh position={[0, 2.6 * scale, 0]} castShadow>
          <cylinderGeometry args={[0.22, 0.28, 5.2 * scale, 8]} />
          <meshStandardMaterial color="#5a3f24" roughness={0.85} />
        </mesh>
        {/* pennant */}
        <mesh position={[1.5 * scale, 4.2 * scale, 0]} castShadow>
          <planeGeometry args={[3 * scale, 1.7 * scale]} />
          <meshStandardMaterial map={label} transparent roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
        {/* base */}
        <mesh position={[0, 0.15, 0]} receiveShadow>
          <cylinderGeometry args={[1.1, 1.35, 0.4, 10]} />
          <meshStandardMaterial color="#6d5233" roughness={0.95} />
        </mesh>
      </group>
    </group>
  )
}

export function ColonyMarkers() {
  return (
    <group>
      {Object.entries(COLONIES).map(([name, shape]) => (
        <Marker key={name} name={name} capital={shape.capital} group={shape.group} />
      ))}
    </group>
  )
}

/** The Committee of Five's location: Philadelphia, marked with a taller banner. */
export function CommitteeOfFive({ position }: { position: [number, number, number] }) {
  const label = useMemo(() => makeLabelTexture('Committee of Five', '#2c1b18', '#f2e3b8'), [])
  return (
    <group position={position}>
      <mesh position={[0, 3.6, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.38, 7.2, 10]} />
        <meshStandardMaterial color="#3b2a1c" roughness={0.8} />
      </mesh>
      <mesh position={[2.1, 6.0, 0]} castShadow>
        <planeGeometry args={[4.2, 2.1]} />
        <meshStandardMaterial map={label} transparent roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.18, 0]} receiveShadow>
        <cylinderGeometry args={[1.7, 2.0, 0.5, 14]} />
        <meshStandardMaterial color="#5b4329" roughness={0.95} />
      </mesh>
    </group>
  )
}
