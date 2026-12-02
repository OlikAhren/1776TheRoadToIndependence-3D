# Map geometry tooling

`game/src/mapGeometry.ts` and `game/public/landmask.png` are generated, not hand-drawn.

- Source: [Natural Earth](https://www.naturalearthdata.com/) 50m public-domain vectors
  (`ne_50m_admin_1_states_provinces`, `ne_50m_lakes`, `ne_50m_land`).
- `extract-map.mjs` projects the 13 states, the Great Lakes and the Appalachian crest
  with an Albers equal-area conic centred on the eastern seaboard, and writes
  `geometry.json` + `land-projected.json`.
- `emit-geometry.mjs` turns those into `game/src/mapGeometry.ts` and
  `game/public/landmask.png`.

Sheet space is `u = 0..1` west to east and `v = 0..1` north to south. The land mask
uses the same space: white is land, black is water.
