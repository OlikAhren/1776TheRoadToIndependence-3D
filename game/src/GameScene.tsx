// The whole scene: terrain, ocean, forest, markers and the rider, lit like a
// lit model on an old map table.
import { useMemo } from 'react'
import * as THREE from 'three'
import { EffectComposer, Bloom, SMAA, Vignette } from '@react-three/postprocessing'
import Terrain from './Terrain'
import Ocean from './Ocean'
import Forest from './Forest'
import { ColonyMarkers, CommitteeOfFive } from './Markers'
import PostalRider from './PostalRider'
import { makeLandMask } from './landMask'
import { toWorld } from './terrain'
import { COLONIES } from './mapData'

export const SUN_DIR = new THREE.Vector3(-0.55, 0.72, 0.42).normalize()

export default function GameScene() {
  const landMask = useMemo(() => makeLandMask(), [])

  const committeePosition = useMemo(() => {
    const pa = COLONIES['Pennsylvania'].capital
    const [wx, wz] = toWorld(pa[0], pa[1])
    return [wx, 0, wz] as [number, number, number]
  }, [])

  // A mail route: Philadelphia -> New York -> New Haven -> Philadelphia.
  const riderRoute = useMemo<[number, number][]>(() => [
    COLONIES['Pennsylvania'].capital,
    COLONIES['New York'].capital,
    COLONIES['Connecticut'].capital,
    COLONIES['New Jersey'].capital,
  ], [])

  return (
    <>
      {/* Warm key light with soft shadows - the "lit model on a table" look. */}
      <directionalLight
        position={[SUN_DIR.x * 160, SUN_DIR.y * 160, SUN_DIR.z * 160]}
        intensity={2.5}
        color="#ffe6bd"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={20}
        shadow-camera-far={520}
        shadow-camera-left={-170}
        shadow-camera-right={170}
        shadow-camera-top={220}
        shadow-camera-bottom={-220}
        shadow-bias={-0.0006}
        shadow-normalBias={0.06}
      />
      {/* Cool sky fill, so shadows are blue rather than black. */}
      <hemisphereLight args={['#bcd6ea', '#6b563a', 1.05]} />
      <ambientLight intensity={0.28} color="#f0e2c4" />
      {/* A soft rim from the Atlantic. */}
      <directionalLight position={[120, 60, 140]} intensity={0.5} color="#a9c8e0" />

      <Ocean landMask={landMask} sunDir={SUN_DIR} />
      <Terrain />
      <Forest count={1500} />
      <ColonyMarkers />
      <CommitteeOfFive position={committeePosition} />
      <PostalRider route={riderRoute} />

      {/* Post-processing: a gentle bloom on the sun glint, SMAA edges, and a
          vignette that frames the map like an old document. */}
      <EffectComposer multisampling={0} enableNormalPass={false}>
        <Bloom intensity={0.42} luminanceThreshold={0.72} luminanceSmoothing={0.28} mipmapBlur radius={0.6} />
        <SMAA />
        <Vignette offset={0.28} darkness={0.52} eskil={false} />
      </EffectComposer>
    </>
  )
}
