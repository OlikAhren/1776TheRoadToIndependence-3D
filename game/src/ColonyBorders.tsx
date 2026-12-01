// Colony outlines: a thin ink ribbon draped on the terrain along each polygon edge.
import * as THREE from 'three'
import { useMemo } from 'react'
import { COLONIES } from './mapData'
import { heightAt, toWorld } from './terrain'

const HALF_WIDTH = 0.25 // ribbon is ~0.5 world units wide
const LIFT = 0.2
const STEP = 0.006 // normalised sample spacing along an edge

export default function ColonyBorders() {
  const geometry = useMemo(() => {
    const pos: number[] = []
    const idx: number[] = []
    for (const shape of Object.values(COLONIES)) {
      const pts = shape.points
      for (let e = 0; e < pts.length; e++) {
        const [ax, ay] = pts[e]
        const [bx, by] = pts[(e + 1) % pts.length]
        const len = Math.hypot(bx - ax, by - ay)
        const steps = Math.max(1, Math.ceil(len / STEP))
        // World-space perpendicular for the ribbon width (same for the whole edge).
        const [wax, waz] = toWorld(ax, ay)
        const [wbx, wbz] = toWorld(bx, by)
        const dl = Math.hypot(wbx - wax, wbz - waz) || 1
        const nx = (-(wbz - waz) / dl) * HALF_WIDTH
        const nz = ((wbx - wax) / dl) * HALF_WIDTH
        for (let s = 0; s <= steps; s++) {
          const f = s / steps
          const u = ax + (bx - ax) * f, v = ay + (by - ay) * f
          const [wx, wz] = toWorld(u, v)
          const y = heightAt(u, v) + LIFT
          const base = pos.length / 3
          pos.push(wx - nx, y, wz - nz, wx + nx, y, wz + nz)
          if (s > 0) idx.push(base - 2, base - 1, base, base - 1, base + 1, base)
        }
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    return g
  }, [])

  return (
    <mesh geometry={geometry} renderOrder={2}>
      <meshBasicMaterial color="#3d2a17" side={THREE.DoubleSide} transparent opacity={0.85} />
    </mesh>
  )
}
