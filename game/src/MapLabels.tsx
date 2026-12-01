// Names written flat on the map: colony names on the land, and a wide-spaced
// "ATLANTIC OCEAN" on the water. Transparent canvas textures, no external fonts.
import * as THREE from 'three'
import { useMemo } from 'react'
import { COLONIES } from './mapData'
import { heightAt, toWorld, eastEdgeAt, WATER_Y } from './terrain'

function inkTexture(text: string, px: number, spacing: number, color: string, alpha: number, italic = false) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const font = `${italic ? 'italic ' : ''}bold ${px}px Georgia, "Times New Roman", serif`
  ctx.font = font
  // letterSpacing is widely supported; fall back to the unspaced width if not.
  ;(ctx as unknown as { letterSpacing: string }).letterSpacing = `${spacing}px`
  const w = Math.ceil(ctx.measureText(text).width) + 40
  const h = Math.ceil(px * 1.6)
  canvas.width = w
  canvas.height = h
  ctx.font = font
  ;(ctx as unknown as { letterSpacing: string }).letterSpacing = `${spacing}px`
  ctx.fillStyle = color
  ctx.globalAlpha = alpha
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, w / 2, h / 2)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return { tex, aspect: w / h }
}

/** Area centroid of a polygon (falls back to the vertex mean for degenerate shapes). */
function centroid(pts: [number, number][]): [number, number] {
  let a = 0, cx = 0, cy = 0
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const cross = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1]
    a += cross
    cx += (pts[j][0] + pts[i][0]) * cross
    cy += (pts[j][1] + pts[i][1]) * cross
  }
  if (Math.abs(a) < 1e-9) {
    return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length]
  }
  return [cx / (3 * a), cy / (3 * a)]
}

export default function MapLabels() {
  const items = useMemo(() => {
    return Object.entries(COLONIES).map(([name, shape]) => {
      const [cu, cv] = centroid(shape.points)
      const us = shape.points.map((p) => p[0])
      const vs = shape.points.map((p) => p[1])
      const [x0, z0] = toWorld(Math.min(...us), Math.min(...vs))
      const [x1, z1] = toWorld(Math.max(...us), Math.max(...vs))
      const { tex, aspect } = inkTexture(name.toUpperCase(), 52, 3, '#2c1b10', 0.82)
      // Fit: at most ~72% of the colony's width and capped overall, so the
      // crowded New England colonies get small lettering instead of colliding.
      // Tiny colonies (Rhode Island, Delaware) get a legible minimum width.
      const width = Math.max(7.5, Math.min((x1 - x0) * 0.72, 20))
      const height = width / aspect
      const [wx, wz] = toWorld(cu, cv)
      // Nudge the name away from the state house so the two never collide.
      const [hx, hz] = toWorld(shape.capital[0], shape.capital[1])
      const dx = wx - hx
      const dz = wz - hz
      const len = Math.hypot(dx, dz) || 1
      const push = Math.min(3.2, len * 0.4)
      const pos: [number, number, number] = [wx + (dx / len) * push, heightAt(cu, cv) + 0.35, wz + (dz / len) * push]
      return { name, tex, width, height, pos, zspan: z1 - z0 }
    })
  }, [])

  const ocean = useMemo(() => {
    const v = 0.42
    const u = eastEdgeAt(v) + 0.15
    const [wx, wz] = toWorld(u, v)
    const { tex, aspect } = inkTexture('ATLANTIC OCEAN', 72, 14, '#e6eef2', 0.34, true)
    const width = 62
    return { tex, width, height: width / aspect, pos: [wx, WATER_Y + 0.08, wz] as [number, number, number] }
  }, [])

  return (
    <group>
      {items.map((it) => (
        <mesh key={it.name} position={it.pos} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
          <planeGeometry args={[it.width, it.height]} />
          <meshBasicMaterial map={it.tex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
      <mesh position={ocean.pos} rotation={[-Math.PI / 2, 0, Math.PI / 2]} renderOrder={3}>
        <planeGeometry args={[ocean.width, ocean.height]} />
        <meshBasicMaterial map={ocean.tex} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}
