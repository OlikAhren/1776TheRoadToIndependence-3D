// The land mask: a texture where R = 1 on land, 0 at sea. The ocean shader
// samples it to place foam at the coastline, and the tree scatter uses it to
// keep trees on dry ground.
import * as THREE from 'three'
import { buildHeightField } from './terrain'

export function makeLandMask(): THREE.Texture {
  const field = buildHeightField()
  const n = field.size
  const data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const v = field.land[i] > 0.5 ? 255 : 0
    data[i * 4] = v
    data[i * 4 + 1] = v
    data[i * 4 + 2] = v
    data[i * 4 + 3] = 255
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat)
  tex.needsUpdate = true
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
  return tex
}
