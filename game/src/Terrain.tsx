// The land itself: a high-resolution heightfield mesh, coloured as an aged
// map with each colony painted in its regional colour.
import * as THREE from 'three'
import { useMemo } from 'react'
import { buildHeightField, toWorld, GRID, colonyAt, gridU, gridV } from './terrain'
import { COLONIES } from './mapData'
import { makeParchment, makeInkWash } from './parchment'

const GROUP_TINT: Record<string, THREE.Color> = {
  newEngland: new THREE.Color('#8f7bb5'),
  middle: new THREE.Color('#6f9a63'),
  southern: new THREE.Color('#c98548'),
}

export default function Terrain() {
  const { geometry, parchment, backdropTex } = useMemo(() => {
    const field = buildHeightField()
    const n = field.size
    const positions = new Float32Array(n * n * 3)
    const colors = new Float32Array(n * n * 3)
    const uvs = new Float32Array(n * n * 2)
    const indices: number[] = []

    const paper = new THREE.Color('#d9c49b')
    const rock = new THREE.Color('#9c8a6a')
    const sand = new THREE.Color('#e6d5ae')
    const c = new THREE.Color()

    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const idx = j * n + i
        // Normalised source-map coords (extended sheet) for colony lookup...
        const u = gridU(i)
        const v = gridV(j)
        const [wx, wz] = toWorld(u, v)
        const h = field.heights[idx]
        positions[idx * 3] = wx
        positions[idx * 3 + 1] = h
        positions[idx * 3 + 2] = wz
        // ...but the paper texture just spans the sheet 0..1.
        uvs[idx * 2] = i / GRID
        uvs[idx * 2 + 1] = j / GRID

        if (field.land[idx] === 0) {
          // Sea floor: a deep, cold wash.
          c.set('#1b2f42')
          colors[idx * 3] = c.r; colors[idx * 3 + 1] = c.g; colors[idx * 3 + 2] = c.b
        } else {
          const colony = colonyAt(u, v)
          const tint = colony ? GROUP_TINT[COLONIES[colony].group] : null
          // Height blend: sand at the water, grass in the middle, rock up high.
          // Land is low now (0.6..~6), so the blend range is 0.6..6.
          const t = Math.min(1, Math.max(0, (h - 0.6) / 5.4))
          c.copy(paper).lerp(rock, Math.max(0, (t - 0.35) / 0.65))
          if (h < 1.3) c.lerp(sand, Math.max(0, 1 - (h - 0.6) / 0.7) * 0.6)
          if (tint) {
            // Regional wash, strongest in the lowlands so mountains stay neutral.
            const strength = 0.62 * (1 - Math.min(1, Math.max(0, (t - 0.45) / 0.55)) * 0.55)
            c.lerp(tint, strength)
          }
          colors[idx * 3] = c.r; colors[idx * 3 + 1] = c.g; colors[idx * 3 + 2] = c.b
        }
      }
    }

    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        const a = j * n + i
        const b = a + 1
        const c = a + n
        const d = c + 1
        indices.push(a, c, b, b, c, d)
      }
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()

    const parchment = makeParchment()
    // The huge backdrop sheet reuses the same paper, tiled so the grain stays fine.
    const backdropTex = parchment.clone()
    backdropTex.repeat.set(40, 40)
    backdropTex.needsUpdate = true
    return { geometry: geo, parchment, backdropTex, ink: makeInkWash() }
  }, [])

  return (
    <group>
      {/* Backdrop "sheet of paper": so wide that no zoom or pan ever shows a void.
          Sits below the sea floor (-1.2) so it never z-fights with the terrain.
          It does NOT receive shadows: the shadow camera's rectangular frustum
          otherwise cuts a hard diagonal line across the paper. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.6, 0]} receiveShadow={false}>
        <planeGeometry args={[4000, 4000]} />
        <meshStandardMaterial map={backdropTex} color="#cdb98f" roughness={1} metalness={0} />
      </mesh>
      <mesh geometry={geometry} receiveShadow castShadow>
        <meshStandardMaterial
          vertexColors
          map={parchment}
          roughness={0.94}
          metalness={0}
          normalScale={new THREE.Vector2(0.4, 0.4)}
        />
      </mesh>
    </group>
  )
}
