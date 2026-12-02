import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useEffect, useRef, useState } from 'react'
import { useThree } from '@react-three/fiber'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import GameScene from './GameScene'
import Hud from './Hud'
import { COLONIES, MAP_W, MAP_D } from './mapGeometry'
import { loadMapField } from './terrain'

// Cap the pixel ratio: fill rate scales with the square of the ratio, and a
// 3x display would shade 9x the pixels of 1x. Classroom Chromebooks are
// fill-rate bound, and iPads have a high DPR but a modest GPU.
const DPR_CAP = 1.5

// Camera geometry, north up. The ground band a camera at distance d sees along
// z is [target.z - BAND_N * d, target.z + BAND_S * d], derived from the pitch
// and the field of view. A steeper pitch foreshortens the far north less, so
// the crowded New England colonies stay legible while the southern colonies
// still read as a lit diorama.
const FOV = 44
// Camera ELEVATION above the ground plane: 42 degrees (it was 32), i.e. about 10 degrees more
// overhead, still far from top-down. OrbitControls measures its polar angle from the vertical, so
// the polar limits below are PI/2 - ALPHA. (The band maths and the start position use the elevation.)
const ALPHA = (42 * Math.PI) / 180
const BAND_N = Math.sin(ALPHA) / Math.tan(ALPHA - (FOV * Math.PI) / 360) - Math.cos(ALPHA)
const BAND_S = Math.cos(ALPHA) - Math.sin(ALPHA) / Math.tan(ALPHA + (FOV * Math.PI) / 360)

// The thirteen colonies in world units, computed at runtime from the authoritative
// outlines: the bounding box of every ring, sheet (u, v) -> world (x, z).
let cu0 = Infinity, cu1 = -Infinity, cv0 = Infinity, cv1 = -Infinity
for (const c of COLONIES) for (const ring of c.polygons) for (const [u, v] of ring) {
  if (u < cu0) cu0 = u
  if (u > cu1) cu1 = u
  if (v < cv0) cv0 = v
  if (v > cv1) cv1 = v
}
const COL_X0 = (cu0 - 0.5) * MAP_W, COL_X1 = (cu1 - 0.5) * MAP_W
const COL_Z0 = (cv0 - 0.5) * MAP_D, COL_Z1 = (cv1 - 0.5) * MAP_D

// --- Default view -----------------------------------------------------------
// Pennsylvania is the focus. Its centre is the middle of its polygon's bounding box (sheet space ->
// world), and the default distance shows a ground band 250 world units deep (z), about 2x the
// north-south extent of Pennsylvania plus its neighbours, so they fill roughly half the frame.
const PA = COLONIES.find((c) => c.name === 'Pennsylvania')!
let pu0 = Infinity, pu1 = -Infinity, pv0 = Infinity, pv1 = -Infinity
for (const ring of PA.polygons) for (const [u, v] of ring) {
  if (u < pu0) pu0 = u
  if (u > pu1) pu1 = u
  if (v < pv0) pv0 = v
  if (v > pv1) pv1 = v
}
const PA_X = ((pu0 + pu1) / 2 - 0.5) * MAP_W, PA_Z = ((pv0 + pv1) / 2 - 0.5) * MAP_D
const DEFAULT_BAND = 250
const DEFAULT_DIST = DEFAULT_BAND / (BAND_N + BAND_S)
// The playable area: the thirteen colonies plus their immediate surroundings. The visible ground
// band at distance d is (BAND_N + BAND_S) * d deep, so the maximum zoom-out fixes the deepest view:
// MAX_BAND covers the colonies (about 386 units north-south) plus a margin.
const MAX_BAND = 770
const MAX_DIST = MAX_BAND / (BAND_N + BAND_S)
const MIN_DIST = 35
// The ground band is [z - BAND_N d, z + BAND_S d] around the camera target's z; offset the target
// so Pennsylvania sits at the middle of the frame rather than at the band's far edge.
const TARGET0 = new THREE.Vector3(PA_X, 0, PA_Z)
const PAN_X = 105 // horizontal pan limit either side of the colonies' centre, world units
// The visible band may reach this far past the colonies: some western land and the north-east
// shore up north, and Florida and the Gulf in the south, but not acres of blank water or terrain.
const EDGE_N = 60, EDGE_S = 210

/** Keeps the pan inside the colonies; re-clamps after every control change and resize. */
function PanLimiter({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const aspect = size.width / size.height
  const aspectRef = useRef(aspect)
  aspectRef.current = aspect

  const clamp = useRef(() => {})
  clamp.current = () => {
    const c = controls.current
    if (!c) return
    const dist = camera.position.distanceTo(c.target)
    // Z: the whole visible band [t - BAND_N d, t + BAND_S d] must stay inside the playable strip
    // [COL_Z0 - EDGE_N, COL_Z1 + EDGE_S]. Zoomed out to MAX_DIST the band exactly fits it, so the
    // allowance shrinks to nothing; if the band is ever deeper than the strip, centre on it.
    const zLo = COL_Z0 - EDGE_N + BAND_N * dist
    const zHi = COL_Z1 + EDGE_S - BAND_S * dist
    const tz = zLo > zHi ? (COL_Z0 - EDGE_N + COL_Z1 + EDGE_S) / 2 : THREE.MathUtils.clamp(c.target.z, zLo, zHi)
    // X: the thirteen colonies stay roughly centred: the view centre may move at most PAN_X (150)
    // world units either side of their centre.
    const cx = (COL_X0 + COL_X1) / 2
    const tx = THREE.MathUtils.clamp(c.target.x, cx - PAN_X, cx + PAN_X)
    const dx = tx - c.target.x, dz = tz - c.target.z
    if (dx !== 0 || dz !== 0) {
      c.target.x = tx; c.target.z = tz
      camera.position.x += dx; camera.position.z += dz
    }
  }

  useEffect(() => {
    const c = controls.current
    if (!c) return
    const f = () => clamp.current()
    c.addEventListener('change', f)
    f()
    return () => c.removeEventListener('change', f)
  }, [controls])
  useEffect(() => { clamp.current() }, [aspect])
  return null
}

export default function App() {
  const controls = useRef<OrbitControlsImpl>(null)
  // The scene needs the land mask decoded before it can build terrain, borders and labels.
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => { loadMapField().then(() => setReady(true), () => setError(true)) }, [])
  if (error) return <div style={{ color: '#eee', padding: 20 }}>The map could not be loaded.</div>
  if (!ready) return <div style={{ position: 'fixed', inset: 0, background: '#101a24', color: '#d9c49b', fontFamily: 'Georgia, serif', padding: 20 }}>Unrolling the map…</div>
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Canvas
        shadows
        dpr={[1, DPR_CAP]}
        // Start part-way in at a locked pitch, looking at Pennsylvania.
        camera={{
          position: [TARGET0.x, TARGET0.y + DEFAULT_DIST * Math.sin(ALPHA), TARGET0.z + DEFAULT_DIST * Math.cos(ALPHA)],
          fov: FOV, near: 1, far: 3000,
        }}
        gl={{
          antialias: false,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        onCreated={({ gl }) => {
          gl.setClearColor('#101a24')
        }}
      >
        <GameScene />
        <OrbitControls
          ref={controls}
          // Look down the coastline from the Atlantic, with north up.
          target={[TARGET0.x, TARGET0.y, TARGET0.z]}
          enableRotate={false}
          enablePan
          enableZoom
          screenSpacePanning={false}
          minDistance={MIN_DIST}
          maxDistance={MAX_DIST}
          minPolarAngle={Math.PI / 2 - ALPHA}
          maxPolarAngle={Math.PI / 2 - ALPHA}
          enableDamping
          dampingFactor={0.08}
          rotateSpeed={0.5}
          zoomSpeed={0.9}
          panSpeed={0.9}
          touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }}
          mouseButtons={{
            LEFT: THREE.MOUSE.PAN,
            MIDDLE: THREE.MOUSE.DOLLY,
            RIGHT: THREE.MOUSE.ROTATE,
          }}
        />
        <PanLimiter controls={controls} />
      </Canvas>
      <Hud />
    </div>
  )
}
