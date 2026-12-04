// Three waving flags planted in the ground: British (beside the "British Territory" lettering), French (on the
// Gulf coast above the "Gulf of Mexico" label) and Spanish (in Florida). The poles are plain cylinders sunk into
// the terrain; the cloth is a small subdivided plane whose vertices are waved in the vertex shader (free on the CPU).
import * as THREE from 'three'
import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { britRibbon } from './britRibbon'
import { toWorld, toSheet, heightAtXZ, isLandAt, inlandAt, GULF_OF_MEXICO_LABEL } from './terrain'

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

/** First land point at least `inl` units inland, searching from (u, v) in direction (du, dv). */
function landNear(u: number, v: number, du: number, dv: number, inl = 8): [number, number] {
  for (let i = 0; i < 200; i++) { const uu = u + du * i * 0.002, vv = v + dv * i * 0.002; if (isLandAt(uu, vv) && inlandAt(uu, vv) >= inl) return [uu, vv] }
  return [u, v]
}

/** World positions of the three flag poles (British, French, Spanish); MapLabels writes the territory words beside them. */
export function flagAnchors() {
  const R = britRibbon()
  // British: just west of the lettering's south end, planted on open land beside the text
  const bx = R.cx + R.nx * (R.half + 5) - R.dx * R.len * 0.32, bz = R.cz + R.nz * (R.half + 5) - R.dz * R.len * 0.32
  // French: Gulf coast directly north of the "Gulf of Mexico" label
  const [fu, fv] = landNear(GULF_OF_MEXICO_LABEL.u - 0.04, GULF_OF_MEXICO_LABEL.v - 0.03, 0, -1)
  const [fx, fz] = toWorld(fu, fv)
  // Spanish: middle of the Florida peninsula
  const [su, sv] = landNear(0.52, 0.89, 0, 1, 10)
  const [sx, sz] = toWorld(su, sv)
  return { british: { x: bx, z: bz }, french: { x: fx, z: fz }, spanish: { x: sx, z: sz } }
}

export default function Flags() {
  const { flags, timeU } = useMemo(() => {
    const A = flagAnchors()
    const { x: bx, z: bz } = A.british, { x: fx, z: fz } = A.french, { x: sx, z: sz } = A.spanish
    const timeU = { value: 0 }
    const mk = (kind: 'gb' | 'fr' | 'es', x: number, z: number, phase: number) => {
      const mat = new THREE.ShaderMaterial({ uniforms: { uTime: timeU, uPhase: { value: phase }, uMap: { value: flagTexture(kind) } }, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide })
      const geo = new THREE.PlaneGeometry(CLOTH_W, CLOTH_H, 16, 6); geo.translate(CLOTH_W / 2, 0, 0)
      return { x, z, y: heightAtXZ(x, z), mat, geo }
    }
    return { flags: [mk('gb', bx, bz, 0), mk('fr', fx, fz, 2), mk('es', sx, sz, 4)], timeU }
  }, [])
  useFrame((s) => { timeU.value = s.clock.elapsedTime })
  void toSheet
  return (
    <group>
      {flags.map((f, i) => (
        <group key={i} position={[f.x, f.y, f.z]}>
          {/* pole sunk 1.2 units into the ground */}
          <mesh position={[0, POLE_H / 2 - 1.2, 0]} castShadow><cylinderGeometry args={[0.18, 0.24, POLE_H + 2.4, 6]} /><meshStandardMaterial color="#4a3422" roughness={0.9} /></mesh>
          <mesh position={[0, POLE_H + 1.2, 0]}><sphereGeometry args={[0.35, 8, 6]} /><meshStandardMaterial color="#d9a82a" metalness={0.6} roughness={0.35} /></mesh>
          <mesh position={[0.18, POLE_H - CLOTH_H / 2 - 0.4, 0]} geometry={f.geo} material={f.mat} frustumCulled={false} />
        </group>
      ))}
    </group>
  )
}
