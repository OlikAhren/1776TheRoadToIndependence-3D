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

## Region shots (`tools/region-shot.mjs`)

`node tools/region-shot.mjs http://127.0.0.1:4173/ <outDir> <name:u:v:zoom> ...` (u = east, v = south, zoom = wheel-in clicks).
Pan targets west of about u=0.30 are clamped (PAN_X = 70) and never converge; use the extremes below instead.

| name | spec | shows |
|---|---|---|
| ne | ne:0.72:0.37:5 | NH/MA/CT/RI houses, labels |
| ct-ri | ct-ri:0.73:0.39:5 | CT/RI divider |
| de-nj | de-nj:0.72:0.46:4 | NJ/DE |
| mid-atlantic | mid:0.60:0.56:3 | PA/MD/VA, riders, carriage |
| ga | ga:0.38:0.73:3 | Georgia / SC |
| sea | sea:0.90:0.50:2 | ocean, ships |
| lakes | lakes:0.30:0.36:3 | Great Lakes (top-left of the map; also visible at the left pan limit, left:0.0:0.5:0) |
| flags | flags:0.30:0.60:2 | British flag beside the British Territory lettering |
| gulf | fl:0.38:0.88:2 | French flag (Gulf coast) and Spanish flag (Florida) |
| top / left / right / bottom | top:0.66:0.05:0, left:0.0:0.5:0, right:1.0:0.5:0, bottom:0.45:1.0:0 | pan-limit extremes |
