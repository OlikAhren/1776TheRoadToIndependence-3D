// Three waving flags planted in the ground: British (beside the "British Territory" lettering), French (on the
// Gulf coast above the "Gulf of Mexico" label) and Spanish (in Florida). The poles are plain cylinders sunk into
// the terrain; the cloth is a small subdivided plane whose vertices are waved in the vertex shader (free on the CPU).
import * as THREE from 'three'
import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { flagAnchors } from './territory'
import { toSheet, heightAtXZ, isLandAt } from './terrain'
import { britRibbon } from './britRibbon'

const POLE_H = 11, CLOTH_W = 8, CLOTH_H = 5

function flagTexture(kind: 'gb' | 'fr' | 'es') {
  const c = document.createElement('canvas'); c.width = 240; c.height = 150
  const g = c.getContext('2d')!
  if (kind === 'fr') {
    g.fillStyle = '#1f3f9a'; g.fillRect(0, 0, 80, 150); g.fillStyle = '#f4f1e8'; g.fillRect(80, 0, 80, 150); g.fillStyle = '#c8202c'; g.fillRect(160, 0, 80, 150)
  } else if (kind === 'es') {
    g.fillStyle = '#c8202c'; g.fillRect(0, 0, 240, 150); g.fillStyle = '#f2c21a'; g.fillRect(0, 38, 240, 74)
    g.fillStyle = '#8a3a2a'; g.fillRect(40, 56, 24, 38)
  } else {
    g.fillStyle = '#1b2f6e'; g.fillRect(0, 0, 240, 150)
    g.strokeStyle = '#f4f1e8'; g.lineWidth = 30; g.beginPath(); g.moveTo(0, 0); g.lineTo(240, 150); g.moveTo(240, 0); g.lineTo(0, 150); g.stroke()
    g.strokeStyle = '#c8202c'; g.lineWidth = 10; g.beginPath(); g.moveTo(0, 0); g.lineTo(240, 150); g.moveTo(240, 0); g.lineTo(0, 150); g.stroke()
    g.fillStyle = '#f4f1e8'; g.fillRect(90, 0, 60, 150); g.fillRect(0, 45, 240, 60)
    g.fillStyle = '#c8202c'; g.fillRect(104, 0, 32, 150); g.fillRect(0, 59, 240, 32)
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}

const vert = /* glsl */`
  uniform float uTime; uniform float uPhase;
  varying vec2 vUv; varying float vShade;
  void main() {
    vUv = uv;
    float k = uv.x; // 0 at the pole, 1 at the fly end
    float w = sin(uv.x * 7.0 - uTime * 3.2 + uPhase) * 0.55 * k + sin(uv.x * 3.0 + uv.y * 2.0 - uTime * 2.1 + uPhase) * 0.3 * k;
    vec3 p = position;
    p.z += w;
    p.y += sin(uv.x * 5.0 - uTime * 2.6 + uPhase) * 0.12 * k;
    vShade = 0.86 + 0.28 * cos(uv.x * 7.0 - uTime * 3.2 + uPhase) * k;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`
const frag = /* glsl */`
  uniform sampler2D uMap; varying vec2 vUv; varying float vShade;
  void main() { vec4 c = texture2D(uMap, vUv); gl_FragColor = vec4(c.rgb * vShade, 1.0);
    #include <colorspace_fragment>
  }`


/**
 * The Spanish flag cloth as a self-contained waving component: the same shader, texture and
 * size as the flags planted in the ground, so a flag flown anywhere matches them exactly.
 */
export function WavingFlag({
  kind = 'es', x, y, z, scale = 1, phase = 0,
}: { kind?: 'gb' | 'fr' | 'es'; x: number; y: number; z: number; scale?: number; phase?: number }) {
  const { mat, geo } = useMemo(() => {
    const uniforms = { uTime: { value: 0 }, uPhase: { value: phase }, uMap: { value: flagTexture(kind) } }
    const m = new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide })
    const g = new THREE.PlaneGeometry(CLOTH_W, CLOTH_H, 16, 6)
    g.translate(CLOTH_W / 2, 0, 0)
    return { mat: m, geo: g }
  }, [kind, phase])
  useFrame((s) => { (mat.uniforms.uTime.value as number) = s.clock.elapsedTime })
  const POLE = 11 * scale
  return (
    <group position={[x, y, z]} scale={scale}>
      {/* pole sunk into the ground */}
      <mesh position={[0, POLE / 2 - 1.2, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.24, POLE + 2.4, 6]} />
        <meshStandardMaterial color="#4a3422" roughness={0.9} />
      </mesh>
      <mesh position={[0, POLE + 1.2, 0]}>
        <sphereGeometry args={[0.35, 8, 6]} />
        <meshStandardMaterial color="#d9a82a" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0.18, POLE - CLOTH_H / 2 - 0.4, 0]} geometry={geo} material={mat} frustumCulled={false} />
    </group>
  )
}

/** A single feather, drawn on a canvas: a pale plume with a darker shaft. */
function featherTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#f0e7d2'
  g.beginPath()
  g.moveTo(64, 246)
  g.quadraticCurveTo(14, 150, 62, 14)
  g.quadraticCurveTo(116, 150, 64, 246)
  g.closePath()
  g.fill()
  g.strokeStyle = '#b99a63'
  g.lineWidth = 5
  g.beginPath(); g.moveTo(64, 248); g.quadraticCurveTo(56, 130, 64, 12); g.stroke()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}

export default function Flags() {
  const { flags, timeU } = useMemo(() => {
    const A = flagAnchors()
    const { x: bx, z: bz } = A.british, { x: fx, z: fz } = A.french, { x: sx, z: sz } = A.spanish
    const { x: gx, z: gz } = A.spanishSettlements
    const { x: wx, z: wz } = A.spanishWest
    const { x: nx, z: nz } = A.north
    const { x: fnx, z: fnz } = A.frenchNorth
    const timeU = { value: 0 }
    const mk = (kind: 'gb' | 'fr' | 'es', x: number, z: number, phase: number, feather = false) => {
      const mat = new THREE.ShaderMaterial({ uniforms: { uTime: timeU, uPhase: { value: phase }, uMap: { value: flagTexture(kind) } }, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide })
      const geo = new THREE.PlaneGeometry(CLOTH_W, CLOTH_H, 16, 6); geo.translate(CLOTH_W / 2, 0, 0)
      return { x, z, y: heightAtXZ(x, z), mat, geo, feather }
    }
    // The fourth flag stands with the "French and Spanish Settlements" lettering: a Spanish
    // flag, waving like the one in Florida, at the west end of those words.
    // Six flags: British along the Appalachians, British over Florida, British at the northern
    // outpost, French on the Gulf coast, and the two Spanish flags.
    // The feathered flag: the same cloth and the same size as the British flag, standing well to
    // the far left of it, out in the open country west of the "British Territory" lettering.
    const R = britRibbon()
    let ffx = bx + R.nx * 44, ffz = bz + R.nz * 44
    for (let k = 0; k < 40; k++) {
      const [fu, fv] = toSheet(ffx, ffz)
      if (isLandAt(fu, fv)) break
      ffx -= R.nx * 1.5; ffz -= R.nz * 1.5
    }
    const featherFlag = mk('gb', ffx, ffz, 1.6, true)
    return {
      flags: [mk('gb', bx, bz, 0), mk('fr', fx, fz, 2), mk('gb', sx, sz, 4), mk('es', gx, gz, 5.5), mk('es', wx, wz, 1.2), mk('gb', nx, nz, 3.3), mk('fr', fnx, fnz, 2.7), featherFlag],
      timeU,
    }
  }, [])
  useFrame((s) => { timeU.value = s.clock.elapsedTime })
  void toSheet
  const feather = useMemo(() => featherTexture(), [])
  return (
    <group>
      {flags.map((f, i) => (
        <group key={i} position={[f.x, f.y, f.z]}>
          {/* pole sunk 1.2 units into the ground */}
          <mesh position={[0, POLE_H / 2 - 1.2, 0]} castShadow><cylinderGeometry args={[0.18, 0.24, POLE_H + 2.4, 6]} /><meshStandardMaterial color="#4a3422" roughness={0.9} /></mesh>
          <mesh position={[0, POLE_H + 1.2, 0]}><sphereGeometry args={[0.35, 8, 6]} /><meshStandardMaterial color="#d9a82a" metalness={0.6} roughness={0.35} /></mesh>
          <mesh position={[0.18, POLE_H - CLOTH_H / 2 - 0.4, 0]} geometry={f.geo} material={f.mat} frustumCulled={false} />
          {/* The feather, tied to the top of the pole, on the flag far to the west. */}
          {f.feather && (
            <mesh position={[0.55, POLE_H + 3.6, 0]} rotation={[0, 0.2, -0.22]}>
              <planeGeometry args={[3.4, 7.4]} />
              <meshBasicMaterial map={feather} transparent side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  )
}
