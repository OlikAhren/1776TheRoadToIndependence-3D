import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import GameScene from './GameScene'
import Hud from './Hud'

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
const ALPHA = (52 * Math.PI) / 180
const BAND_N = Math.sin(ALPHA) / Math.tan(ALPHA - (FOV * Math.PI) / 360) - Math.cos(ALPHA)
const BAND_S = Math.cos(ALPHA) - Math.sin(ALPHA) / Math.tan(ALPHA + (FOV * Math.PI) / 360)

// The thirteen colonies in world units: z about -59..+137 (New Hampshire's
// northern tip to Georgia's southern border), x about 15..+68.
const COL_Z0 = -59, COL_Z1 = 137, COL_X0 = 15, COL_X1 = 68

// How far past the colonies' own borders the view may reach: a little land
// north (Canada), and none to the south - Georgia's border is the bottom edge.
const MARGIN_N = 6, MARGIN_S = 1

// Fit the band to the colonies, so the default view shows all thirteen and
// zooming out never reveals an empty margin.
const DEFAULT_DIST = (COL_Z1 + MARGIN_S - (COL_Z0 - MARGIN_N)) / (BAND_N + BAND_S)
const MAX_DIST = DEFAULT_DIST
const MIN_DIST = 35
const TARGET0 = new THREE.Vector3(41.8, 0, COL_Z0 - MARGIN_N + BAND_N * DEFAULT_DIST)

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
    // Horizontal fov from the vertical fov and aspect; width at the target distance.
    const hFov = 2 * Math.atan(Math.tan((FOV * Math.PI) / 360) * aspectRef.current)
    const spanX = 2 * dist * Math.tan(hFov / 2)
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
    const cx = (COL_X0 + COL_X1) / 2, colHalf = (COL_X1 - COL_X0) / 2
    const maxOff = Math.max(0, spanX / 4 - colHalf)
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
