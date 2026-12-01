import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import GameScene from './GameScene'
import Hud from './Hud'

// Cap the pixel ratio: fill rate scales with the square of the ratio, and a
// 3x display would shade 9x the pixels of 1x. Classroom Chromebooks are
// fill-rate bound, and iPads have a high DPR but a modest GPU.
const DPR_CAP = 1.5

export default function App() {
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Canvas
        shadows
        dpr={[1, DPR_CAP]}
        camera={{ position: [-6, 172, 232], fov: 44, near: 1, far: 1400 }}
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
          // Look down the coastline from the Atlantic, with north up.
          target={[-6, 0, -6]}
          enableRotate={false}
          enablePan
          enableZoom
          screenSpacePanning={false}
          minDistance={70}
          maxDistance={420}
          minPolarAngle={0.18}
          maxPolarAngle={1.16}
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
      </Canvas>
      <Hud />
    </div>
  )
}
