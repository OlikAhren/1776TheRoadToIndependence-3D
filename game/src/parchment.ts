// Procedural parchment texture.
//
// The look the owner wants is an aged, hand-inked Renaissance map: warm paper
// with fibre grain, foxing stains, ink bleed and drawn coastlines. Rather than
// ship a big texture file, this paints one on a canvas at load time, so the
// download stays tiny and it can be re-tinted per region.
import * as THREE from 'three'

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Value noise on a canvas, used for paper grain and stains. */
function grain(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, scale: number, alpha: number) {
  const rand = mulberry32(seed)
  const gw = Math.ceil(w / scale)
  const gh = Math.ceil(h / scale)
  const img = ctx.createImageData(gw, gh)
  for (let i = 0; i < gw * gh; i++) {
    const v = Math.floor(rand() * 255)
    img.data[i * 4] = v
    img.data[i * 4 + 1] = v
    img.data[i * 4 + 2] = v
    img.data[i * 4 + 3] = Math.floor(alpha * 255)
  }
  const tmp = document.createElement('canvas')
  tmp.width = gw; tmp.height = gh
  tmp.getContext('2d')!.putImageData(img, 0, 0)
  ctx.save()
  ctx.globalCompositeOperation = 'overlay'
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(tmp, 0, 0, w, h)
  ctx.restore()
}

export interface ParchmentOptions {
  size?: number
  base?: string
  edge?: string
  seed?: number
  /** No edge burn or vignette: the texture tiles invisibly (used on the terrain). */
  seamless?: boolean
}

/**
 * Paint an aged-parchment sheet. Returns a canvas texture.
 */
export function makeParchment(opts: ParchmentOptions = {}): THREE.CanvasTexture {
  const size = opts.size ?? 1024
  const base = opts.base ?? '#d8c49a'
  const edge = opts.edge ?? '#8f7448'
  const seed = opts.seed ?? 1776

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  // Base wash with a warm-to-cool gradient, darker at the edges.
  const grad = ctx.createRadialGradient(size * 0.45, size * 0.4, size * 0.05, size * 0.5, size * 0.5, size * 0.78)
  grad.addColorStop(0, '#eadcba')
  grad.addColorStop(0.55, base)
  grad.addColorStop(1, edge)
  ctx.fillStyle = opts.seamless ? base : grad
  ctx.fillRect(0, 0, size, size)

  // Paper fibre.
  grain(ctx, size, size, seed, 2, 0.16)
  grain(ctx, size, size, seed + 17, 5, 0.10)
  grain(ctx, size, size, seed + 91, 13, 0.07)

  // Foxing: soft brown blooms, as on old paper.
  const rand = mulberry32(seed + 404)
  ctx.save()
  for (let i = 0; i < 90; i++) {
    const x = rand() * size
    const y = rand() * size
    const r = 4 + rand() * 26
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    const a = 0.03 + rand() * 0.09
    g.addColorStop(0, `rgba(120, 78, 34, ${a})`)
    g.addColorStop(1, 'rgba(120, 78, 34, 0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  // Deckled, slightly burnt edges (skipped for tiling textures: they would draw a grid).
  if (!opts.seamless) {
  const edgeGrad = ctx.createLinearGradient(0, 0, 0, size)
  edgeGrad.addColorStop(0, 'rgba(70, 44, 18, 0.45)')
  edgeGrad.addColorStop(0.06, 'rgba(70, 44, 18, 0)')
  edgeGrad.addColorStop(0.94, 'rgba(70, 44, 18, 0)')
  edgeGrad.addColorStop(1, 'rgba(70, 44, 18, 0.45)')
  ctx.fillStyle = edgeGrad
  ctx.fillRect(0, 0, size, size)
  const edgeGrad2 = ctx.createLinearGradient(0, 0, size, 0)
  edgeGrad2.addColorStop(0, 'rgba(70, 44, 18, 0.4)')
  edgeGrad2.addColorStop(0.05, 'rgba(70, 44, 18, 0)')
  edgeGrad2.addColorStop(0.95, 'rgba(70, 44, 18, 0)')
  edgeGrad2.addColorStop(1, 'rgba(70, 44, 18, 0.4)')
  ctx.fillStyle = edgeGrad2
  ctx.fillRect(0, 0, size, size)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

/** A small ink-wash texture used to break up flat terrain colour. */
export function makeInkWash(seed = 99, size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const rand = mulberry32(seed)
  ctx.clearRect(0, 0, size, size)
  for (let i = 0; i < 900; i++) {
    const x = rand() * size
    const y = rand() * size
    const r = 6 + rand() * 40
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    const dark = rand() > 0.5
    g.addColorStop(0, dark ? 'rgba(60,44,26,0.05)' : 'rgba(245,232,200,0.05)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(5, 6)
  return tex
}
