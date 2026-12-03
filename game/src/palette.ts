// Runtime palette: the region colours, the border ink and the border width can be changed
// without touching code. game/public/palette.json (written by tools/map-editor) overrides the
// built-in defaults below; the game fetches it at startup and re-paints when it changes.
import { useEffect, useState } from 'react'

export interface Palette {
  /** Region tint for the colonies: New England, Middle, Southern. */
  groups: Record<'newEngland' | 'middle' | 'southern', string>
  /** The ink the colony borders are drawn in, and how wide they are (world units). */
  border: { color: string; width: number }
}

export const DEFAULT_PALETTE: Palette = {
  groups: { newEngland: '#8f7bb5', middle: '#6f9a63', southern: '#c98548' },
  border: { color: '#2b1d12', width: 0.62 },
}

const HEX = /^#[0-9a-f]{6}$/i

function colour(v: unknown, fallback: string): string {
  return typeof v === 'string' && HEX.test(v) ? v : fallback
}

export function mergePalette(raw: unknown): Palette {
  const r = (raw ?? {}) as Partial<Palette>
  const g = (r.groups ?? {}) as Partial<Palette['groups']>
  const b = (r.border ?? {}) as Partial<Palette['border']>
  const width = typeof b.width === 'number' && b.width > 0.2 && b.width < 4 ? b.width : DEFAULT_PALETTE.border.width
  return {
    groups: {
      newEngland: colour(g.newEngland, DEFAULT_PALETTE.groups.newEngland),
      middle: colour(g.middle, DEFAULT_PALETTE.groups.middle),
      southern: colour(g.southern, DEFAULT_PALETTE.groups.southern),
    },
    border: { color: colour(b.color, DEFAULT_PALETTE.border.color), width },
  }
}

let current: Palette = DEFAULT_PALETTE
const listeners = new Set<() => void>()

export function getPalette(): Palette {
  return current
}

/** Replace the live palette; every component using usePalette() re-renders. */
export function setPalette(p: Palette) {
  current = p
  // Handy when checking in the browser console that a saved palette actually loaded.
  ;(globalThis as unknown as { __palette?: Palette }).__palette = p
  for (const l of listeners) l()
}

/** Subscribe a component to the live palette. */
export function usePalette(): Palette {
  const [p, setP] = useState(current)
  useEffect(() => {
    const l = () => setP(current)
    listeners.add(l)
    l()
    return () => { listeners.delete(l) }
  }, [])
  return p
}

/** Load palette.json (if present) and make it live. Safe to call more than once. */
export async function loadPalette(): Promise<Palette> {
  try {
    const res = await fetch(import.meta.env.BASE_URL + 'palette.json', { cache: 'no-store' })
    if (!res.ok) return current
    setPalette(mergePalette(await res.json()))
  } catch {
    // No palette file, or the fetch failed: keep the built-in colours.
  }
  return current
}
