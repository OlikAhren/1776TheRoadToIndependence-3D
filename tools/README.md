# Map geometry tools

The 3D map's shapes come from the owner's own 1776-era reference map
(`BetterMap3.jpg`), not from modern state boundaries.

## Pipeline

1. `extract-1776-outlines.mjs` - traces the map. Run with Playwright + Chromium:
   `node tools/extract-1776-outlines.mjs <path-to-BetterMap3.jpg> <output-dir>`
   It classifies the pixels (New England red / Middle green / Southern yellow /
   British territory grey / ocean blue / drawn ink strokes), floods each colony
   from a seed with the ink strokes acting as barriers, traces each region with
   `crack-follow.mjs`, and writes:
   - `1776-colonies.json` - the colony outlines in image pixels plus the seed,
     pixel count and traced area of every region
   - `landmask.png` - the land/water mask, cropped to the sheet

2. `emit-1776-map.mjs` - turns those into the game data:
   `node tools/emit-1776-map.mjs`
   It writes `game/src/mapGeometry.ts` (the colonies with their 1776 capitals,
   the Appalachian crest, the label anchors) and copies the mask to
   `game/public/landmask.png`.

## Why crack following

Marching squares through cell midpoints is not equivalent to tracing the
boundary between filled and empty pixels: it loses roughly half the area on
diagonal edges, and the resulting "polygon" can be a sliver rather than a
region. Crack following is exact - the traced area equals the filled pixel
count - so a broken extraction is immediately visible. The extractor prints
`tracedArea` next to the pixel count for every colony and flags a mismatch.

## The reference data

`tools/reference/` holds the inputs: the traced outlines, the land mask and the
Natural Earth 50m states file (used only to place each 1776 capital relative to
its outline - the shapes themselves come from the owner's map).
