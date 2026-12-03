import { ridgeUAt, toWorld, isLandAt } from './terrain'
import { MAP_W } from './mapGeometry'

/**
 * World geometry of the "British Territory" ribbon: big letters running along the Appalachian
 * crest (south -> north), set just west of it on the open land. The label, the forest and the
 * peaks all use this one definition, so nothing grows or pokes through the lettering.
 */
export function britRibbon() {
  const WEST = 24 // units west of the crest
  const uOff = WEST / MAP_W
  // The longest stretch of crest that still has open land to its west.
  let vSouth = 0.3, vNorth = 0.6, best = 0
  {
    let start = 0, len = 0
    for (let i = 0; i <= 40; i++) {
      const v = 0.66 - i * 0.01
      if (isLandAt(ridgeUAt(v) - uOff, v)) {
        if (len === 0) start = v
        len++
        if (len > best) { best = len; vSouth = start; vNorth = v }
      } else len = 0
    }
  }
  const [sx, sz] = toWorld(ridgeUAt(vSouth) - uOff, vSouth)
  const [ex, ez] = toWorld(ridgeUAt(vNorth) - uOff, vNorth)
  const ang = Math.atan2(-(ez - sz), ex - sx) // direction of the run: south -> north
  let nx = -Math.sin(ang), nz = -Math.cos(ang) // 'up' of the letters, perpendicular to the run
  if (nx > 0) { nx = -nx; nz = -nz } // 'up' points west, so the word reads bottom-to-top
  return {
    cx: (sx + ex) / 2,
    cz: (sz + ez) / 2,
    dx: Math.cos(ang),
    dz: -Math.sin(ang),
    nx,
    nz,
    len: Math.hypot(ex - sx, ez - sz) * 0.92,
    half: 19, // half the height of the lettering, in world units
  }
}

/** True when a world point lies inside the ribbon strip (+pad), so trees/peaks keep off the lettering. */
export function inBritRibbon(x: number, z: number, pad = 4) {
  const r = britRibbon()
  const px = x - r.cx, pz = z - r.cz
  const s = px * r.dx + pz * r.dz, t = px * r.nx + pz * r.nz
  return Math.abs(s) < r.len / 2 + pad && Math.abs(t) < r.half + pad
}
