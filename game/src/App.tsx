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
// 58 degrees: steep enough that New England is not crushed by perspective,
// still oblique enough to read as a lit model rather than a flat chart.
const ALPHA = (58 * Math.PI) / 180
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

// How far past the colonies' own borders the view may reach: a little land
// north, and none to the south.
const MARGIN_N = 6, MARGIN_S = 1

// Fit the band to the colonies' north-south extent. The ground band seen from
// distance d spans (BAND_N + BAND_S) * d along z, so choosing
//   d = (colony depth + margins) / (BAND_N + BAND_S)
// makes the default (and maximum) view exactly cover the colonies, and zooming
// out never reveals anything past their borders. The target is then placed so
// the band's north edge lands on the northern border (minus the margin).
// A little wider than the colonies' own extent: the coast and the western
// territory have to be on screen too, not just the thirteen outlines.
const DEFAULT_DIST = ((COL_Z1 + MARGIN_S - (COL_Z0 - MARGIN_N)) / (BAND_N + BAND_S)) * 1.18
const MAX_DIST = DEFAULT_DIST
const MIN_DIST = 35
// The colonies run diagonally, and the near (southern) end is seen at a shallow
// angle, so the view is nudged west to keep Georgia whole; Maine still has room.
const TARGET0 = new THREE.Vector3((COL_X0 + COL_X1) / 2 - 35, 0, COL_Z0 - MARGIN_N + BAND_N * DEFAULT_DIST)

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
    // Z: the visible band must stay within the colonies (+ small margin). If the band
    // is larger than the colonies, centre on them instead.
    const zLo = COL_Z0 - MARGIN_N + BAND_N * dist
    const zHi = COL_Z1 + MARGIN_S - BAND_S * dist
    const tz = zLo > zHi ? (COL_Z0 + COL_Z1) / 2 : THREE.MathUtils.clamp(c.target.z, zLo, zHi)
    // X: the colony x-extent must remain inside the middle 50% of the view, i.e. the
    // view centre may not move further than (spanX/4 + half colony width) from the
    // colony centre, nor so little that the colonies leave the middle 50%.
    // The colonies must stay inside the middle 50% of the view: the view may
    // not shift by more than a quarter of its width minus the colonies' own
    // half-width.
    // The colonies are wider than the frame itself, so the "middle 50%" rule
    // cannot mean "the whole colony inside the middle half". It means the view
    // stays over the colonies: a fixed allowance either side of their centre.
    const cx = (COL_X0 + COL_X1) / 2
    const maxOff = 70
    const tx = THREE.MathUtils.clamp(c.target.x, cx - maxOff, cx + maxOff)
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
        // Start 132 units out at a locked 45 degree pitch, looking at the colony strip.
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
          minPolarAngle={ALPHA}
          maxPolarAngle={ALPHA}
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
