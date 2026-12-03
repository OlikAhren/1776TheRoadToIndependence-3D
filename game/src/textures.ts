// Textures for the land mask. Kept in their own module so the modules that only need the mask's
// numbers (terrain, labels, borders) do not pull three.js into the first-paint bundle: the scene
// chunk is loaded lazily, and this module lives in it.
import * as THREE from 'three'

export function maskTexture(canvas: HTMLCanvasElement, mipmaps = false): THREE.Texture {
  const t = new THREE.CanvasTexture(canvas)
  t.flipY = false
  // Mipmaps matter: the ocean samples this mask at a grazing angle in the far
  // north-west, and without them the minified lookup aliases into hard
  // diagonal bands across the water.
  t.generateMipmaps = mipmaps
  t.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
  t.magFilter = THREE.LinearFilter
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  t.anisotropy = 8
  return t
}
