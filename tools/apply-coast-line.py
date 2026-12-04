#!/usr/bin/env python3
"""Apply an owner-drawn coastline to the land mask.

The owner marks the new Gulf coastline with a red line on their map image. The map grid is
1:1 with the top-left of that image (the mask is the crop [0,0,850,1990] of it), so the red
pixels can be read straight into mask coordinates.

  python3 tools/apply-coast-line.py <annotated-map.jpg> [--preview out.png] [--apply]

Without --apply it only writes a preview image showing the cut that would be made.
The cut is "water below the line, land above": existing land above the line is never touched.
"""
import sys
from PIL import Image, ImageDraw

MASK = 'game/public/landmask.png'
MASK_W, MASK_H = 850, 1990


def red_line_columns(img):
    """For each mask column, the y of the owner's red line (the southernmost strong red pixel)."""
    rgb = img.convert('RGB')
    W, H = rgb.size
    px = rgb.load()
    cols = {}
    for y in range(min(H, MASK_H)):
        for x in range(min(W, MASK_W)):
            r, g, b = px[x, y]
            if r > 140 and r - g > 55 and r - b > 55:
                cols[x] = max(cols.get(x, -1), y)
    return cols


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args:
        print(__doc__)
        return 1
    src = Image.open(args[0])
    cols = red_line_columns(src)
    if not cols:
        print('no red line found in', args[0])
        return 1
    xs = sorted(cols)
    print('red line: %d columns, x %d..%d' % (len(xs), xs[0], xs[-1]))

    mask = Image.open(MASK).convert('L')
    px = mask.load()
    for x in xs:
        y = cols[x]
        for yy in range(y, MASK_H):
            px[x, yy] = 0

    out = args[1] if len(args) > 1 else 'game/public/landmask.png'
    if '--apply' in sys.argv:
        mask.save(out)
        print('applied the cut to', out)
    else:
        mask.save('/tmp/coast-preview-mask.png')
        # Preview: the mask next to the original, with the line drawn in red.
        before = Image.open(MASK).convert('RGB')
        after = Image.open('/tmp/coast-preview-mask.png').convert('RGB')
        side = Image.new('RGB', (before.width * 2 + 20, before.height), (20, 20, 20))
        side.paste(before, (0, 0)); side.paste(after, (before.width + 20, 0))
        dr = ImageDraw.Draw(side)
        for x, y in cols.items():
            dr.point((x + before.width + 20, y), fill=(255, 40, 40))
        side.crop((0, int(0.68 * before.height), side.width, before.height)).save('/tmp/coast-preview.png')
        print('preview written to /tmp/coast-preview.png')
    return 0


if __name__ == '__main__':
    sys.exit(main())
