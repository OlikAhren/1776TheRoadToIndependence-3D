// The land itself: a high-resolution heightfield mesh, coloured as an aged
// map with each colony painted in its regional colour.
import * as THREE from 'three'
import { useMemo } from 'react'
import { buildHeightField, toWorld, GRID, colonyAt } from './terrain'
import { COLONIES } from './mapData'
import { makeParchment, makeInkWash } from './parchment'

const GROUP_TINT: Record<string, THREE.Color> = {
  newEngland: new THREE.Color('#8f7bb5'),
  middle: new THREE.Color('#6f9a63'),
  southern: new THREE.Color('#c98548'),
}

export default function Terrain() {
  const { geometry, parchment } = useMemo(() => {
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
        const u = i / GRID
        const v = j / GRID
        const [wx, wz] = toWorld(u, v)
        const h = field.heights[idx]
        positions[idx * 3] = wx
        positions[idx * 3 + 1] = h
        positions[idx * 3 + 2] = wz
        uvs[idx * 2] = u
        uvs[idx * 2 + 1] = v

        if (field.land[idx] === 0) {
          // Sea floor: a deep, cold wash.
          c.set('#1b2f42')
          colors[idx * 3] = c.r; colors[idx * 3 + 1] = c.g; colors[idx * 3 + 2] = c.b
        } else {
          const colony = colonyAt(u, v)
          const tint = colony ? GROUP_TINT[COLONIES[colony].group] : null
          // Height blend: sand at the water, grass in the middle, rock up high.
          const t = Math.min(1, Math.max(0, (h + 1) / 12))
          c.copy(paper).lerp(rock, Math.max(0, (t - 0.35) / 0.65))
          if (h < 1.6) c.lerp(sand, Math.max(0, 1 - h / 1.6) * 0.75)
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

    return { geometry: geo, parchment: makeParchment(), ink: makeInkWash() }
  }, [])

  return (
    <group>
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
