# Map editor

A small local editor so the map can be changed by hand, without an agent in the loop.

## Run it

```bash
cd /data/games/1776TheRoadToIndependence-3D
node tools/map-editor/server.mjs
# then open http://127.0.0.1:5177/
```

It only listens on localhost by default. To reach it from another machine on the network
(for example the Chromebook), set the host explicitly:

```bash
MAP_EDITOR_HOST=0.0.0.0 node tools/map-editor/server.mjs
```

Note that the editor can commit and push to GitHub with the repository's deploy key, so only
do that on a network you trust.

## What it edits

**Colours** writes `game/public/palette.json`:

- the three region tints (New England, Middle, Southern),
- the border ink colour and how wide the border lines are.

The game reads that file at runtime, so a colour change shows up in the preview on the next
reload, with no rebuild. The file is also written into `game/dist/` so the running preview
picks it up immediately. The live site gets the change when you publish.

**Borders** draws a new outline for any colony over the owner's scanned map
(`tools/reference/source-map.jpg`, a copy of `BetterMap3.jpg`):

1. Pick the colony, press **Draw new outline**.
2. Click around the colony to place points.
3. Press **Enter** (or click the first point) to close the outline. It is saved straight away
   to `tools/reference/ne-overrides.json`, in reference-image pixels.
4. **Move points** lets you drag the points of the outline you drew.
5. **Use traced outline** throws the drawing away and goes back to the outline traced from
   the scan.

Each colony's border is one closed line, so moving a border means redrawing that colony's
outline - not a single stroke. The generator rounds the corners very slightly when it builds
the map.

## Build and publish

- **Rebuild & preview** runs `tools/emit-1776-map.mjs` (which turns the drawings into
  `game/src/mapGeometry.ts` and `game/public/landmask.png`) and then the site build. Look at
  the result in the preview at http://10.0.2.15:4173/.
- **Publish to GitHub** commits everything and pushes. The live site
  (https://olikahren.github.io/1776TheRoadToIndependence-3D/) is rebuilt by GitHub Actions a
  minute or two later.

Everything the editor writes is plain git-tracked text, so every change shows up as a normal
commit and can be reviewed or undone.

## Coastline editing

The **Coastline** tab draws the land/sea boundary itself (the Gulf coast, the western edge):

- The sea from `game/public/landmask.png` is shown as a translucent blue overlay.
- **Draw coastline** then click along the new shoreline; press Enter or **Close** when done.
  A live preview shows the cut before anything is written.
- **Sea is below/above the line** chooses which side becomes water (below for the Gulf coast).
- **Blend the ends** eases the new line back into the existing coastline at both ends.
- **Save coastline** writes the new mask to `game/public/landmask.png` (and `game/dist/`) and the
  preview picks it up on the next reload; **Publish to GitHub** sends it out.
- **Draw west coast** edits the off-sheet western edge: those points become the closing edge of
  the Gulf coast ring in `game/src/mapGeometry.ts`, so the land's left border can be curved
  instead of a straight line.

Nothing is written until a Save button is pressed, and a coastline that crosses Florida or
Georgia can be checked against the preview before it is saved.
