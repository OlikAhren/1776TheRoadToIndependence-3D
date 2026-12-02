// Names written flat on the map: each colony's full name sized to fit its polygon,
// a faint "British Territory" over the western land, and "Atlantic Ocean" on the water
// reading top-to-bottom. Transparent canvas textures, no external fonts.
import * as THREE from 'three'
import { useMemo } from 'react'
import { heightAtXZ, toWorld, WATER_Y } from './terrain'
import { getLayout } from './labelLayout'

const FONT = 'Georgia, "Times New Roman", serif'

function inkTexture(text: string, px: number, spacing: number, color: string, alpha: number, italic = false) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const font = `${italic ? 'italic ' : ''}bold ${px}px ${FONT}`
  const setup = () => {
    ctx.font = font
    // letterSpacing is widely supported; harmless if absent.
    ;(ctx as unknown as { letterSpacing: string }).letterSpacing = `${spacing}px`
  }
  setup()
  const w = Math.ceil(ctx.measureText(text).width) + 40
  const h = Math.ceil(px * 1.6)
  canvas.width = w
  canvas.height = h
  setup()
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

export default function MapLabels() {
  const items = useMemo(() => {
    // Build every colony texture first: the layout needs each name's true aspect ratio.
    const textures = new Map<string, ReturnType<typeof inkTexture>>()
    const layout = getLayout((name) => {
      if (!textures.has(name)) textures.set(name, inkTexture(name.toUpperCase(), 52, 3, '#2b1d12', 0.85))
      return textures.get(name)!.aspect
    })
    return layout.labels.map((l) => ({
      key: l.name,
      tex: textures.get(l.name)!.tex,
      width: l.width,
      height: l.height,
      pos: [l.x, heightAtXZ(l.x, l.z) + 0.5, l.z] as [number, number, number],
    }))
  }, [])

  const extra = useMemo(() => {
    // "British Territory": large, low-contrast, west of the mountains.
    // West of the Appalachian crest at that latitude, and inside the default view.
    const [bx, bz] = toWorld(0.42, 0.58)
    const brit = inkTexture('British Territory', 64, 6, '#2b1d12', 0.32, true)
    const bw = 92
    // "Atlantic Ocean": rotated 90 degrees CLOCKWISE so it reads top-to-bottom.
    // In the open sea off the Carolinas, where the perspective makes it big
    // enough to read, and where the reference map puts it too.
    const [ox, oz] = toWorld(0.76, 0.84)
    const atl = inkTexture('ATLANTIC OCEAN', 72, 14, '#e6eef2', 0.42, true)
    const aw = 100
    return {
      brit: { tex: brit.tex, width: bw, height: bw / brit.aspect, pos: [bx, heightAtXZ(bx, bz) + 0.5, bz] as [number, number, number] },
      atl: { tex: atl.tex, width: aw, height: aw / atl.aspect, pos: [ox, WATER_Y + 0.08, oz] as [number, number, number] },
    }
  }, [])

  return (
    <group>
      {items.map((it) => (
        <mesh key={it.key} position={it.pos} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
          <planeGeometry args={[it.width, it.height]} />
          <meshBasicMaterial map={it.tex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
      <mesh position={extra.brit.pos} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
        <planeGeometry args={[extra.brit.width, extra.brit.height]} />
        <meshBasicMaterial map={extra.brit.tex} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      {/* Plane lies flat with rotation.x = -PI/2 (text runs along +x, up toward -z). Spinning the
          text a further -PI/2 about the plane's own normal (z) turns it clockwise seen from above,
          so it runs north -> south. In Euler XYZ order the z rotation is applied first (in the plane's
          local frame), so rotation = [-PI/2, 0, -PI/2]. */}
      <mesh position={extra.atl.pos} rotation={[-Math.PI / 2, 0, -Math.PI / 2]} renderOrder={4}>
        <planeGeometry args={[extra.atl.width, extra.atl.height]} />
        <meshBasicMaterial map={extra.atl.tex} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}
