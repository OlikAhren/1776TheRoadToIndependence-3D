#!/usr/bin/env python3
"""Read the owner's red coastline off a game screenshot and cut the land mask along it.

The camera is fitted by making the mapped red line hug the map's own coastline (that is where the
owner drew it), then the line is smoothed, and the mask is cut: water below the line, land above.

  python3 tools/apply-shot-coast.py <screenshot.jpg> [--apply]
"""
import math, sys
from PIL import Image, ImageDraw

MASK = 'game/public/landmask.png'
MASK_W, MASK_H = 850, 1990
MAP_W, MAP_D = 310.0, 726.0
FOV = 44.0
ALPHA = math.radians(42.0)


def camera(tx, tz, dist):
    cam = (tx, dist * math.sin(ALPHA), tz + dist * math.cos(ALPHA))
    fwd = (tx - cam[0], -cam[1], tz - cam[2])
    fl = math.sqrt(sum(c * c for c in fwd)); fwd = tuple(c / fl for c in fwd)
    right = (1.0, 0.0, 0.0)
    up = (right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0])
    ul = math.sqrt(sum(c * c for c in up)); up = tuple(c / ul for c in up)
    return cam, fwd, right, up


def project(X, Z, tx, tz, dist, W, H):
    cam, fwd, right, up = camera(tx, tz, dist)
    v = (X - cam[0], -cam[1], Z - cam[2])
    depth = sum(v[i] * fwd[i] for i in range(3))
    if depth <= 0.01:
        return None
    f = (H / 2) / math.tan(math.radians(FOV / 2))
    sx = W / 2 + f * sum(v[i] * right[i] for i in range(3)) / depth
    sy = H / 2 - f * sum(v[i] * up[i] for i in range(3)) / depth
    return sx, sy


def unproject(sx, sy, tx, tz, dist, W, H):
    cam, fwd, right, up = camera(tx, tz, dist)
    f = (H / 2) / math.tan(math.radians(FOV / 2))
    xc = (sx - W / 2) / f
    yc = -(sy - H / 2) / f
    d = tuple(right[i] * xc + up[i] * yc + fwd[i] for i in range(3))
    if abs(d[1]) < 1e-6:
        return None
    t = -cam[1] / d[1]
    if t <= 0:
        return None
    return cam[0] + d[0] * t, cam[2] + d[2] * t


def red_points(path):
    im = Image.open(path).convert('RGB')
    W, H = im.size
    px = im.load()
    pts = []
    for y in range(H):
        for x in range(W):
            r, g, b = px[x, y]
            if r > 140 and r - g > 55 and r - b > 55:
                pts.append((x, y))
    return W, H, pts


def coast_distance_field():
    """Distance (in mask pixels) from every pixel to the map's own coastline."""
    im = Image.open(MASK).convert('L')
    W, H = im.size
    px = im.load()
    INF = 1e9
    d = [[0.0 if (px[x, y] > 127) != (px[min(W-1, x+1), y] > 127) or (px[x, y] > 127) != (px[x, min(H-1, y+1)] > 127) else INF for x in range(W)] for y in range(H)]
    for y in range(H):
        row = d[y]; prev = d[y-1] if y else None
        for x in range(W):
            b = row[x]
            if b == 0: continue
            if x: b = min(b, row[x-1] + 1)
            if prev:
                b = min(b, prev[x] + 1)
                if x: b = min(b, prev[x-1] + 1.414)
                if x < W-1: b = min(b, prev[x+1] + 1.414)
            row[x] = b
    for y in range(H-1, -1, -1):
        row = d[y]; nxt = d[y+1] if y < H-1 else None
        for x in range(W-1, -1, -1):
            b = row[x]
            if b == 0: continue
            if x < W-1: b = min(b, row[x+1] + 1)
            if nxt:
                b = min(b, nxt[x] + 1)
                if x: b = min(b, nxt[x-1] + 1.414)
                if x < W-1: b = min(b, nxt[x+1] + 1.414)
            row[x] = b
    return d


def main():
    shot = sys.argv[1]
    W, H, red = red_points(shot)
    print('screenshot', W, H, 'red pixels', len(red))
    # One red point per screen column (the southernmost), so the line is a single curve.
    percol = {}
    for x, y in red:
        if x not in percol or y > percol[x]:
            percol[x] = y
    line = sorted(percol.items())
    print('line columns', len(line), 'x', line[0][0], '..', line[-1][0])

    coast = coast_distance_field()
    print('coast distance field built')

    def cost(tx, tz, dist):
        tot = 0.0
        n = 0
        for sx, sy in line[::7]:
            p = unproject(sx, sy, tx, tz, dist, W, H)
            if p is None:
                return 1e9
            mx = int((p[0] / MAP_W + 0.5) * MASK_W)
            my = int((p[1] / MAP_D + 0.5) * MASK_H)
            if not (0 <= mx < MASK_W and 0 <= my < MASK_H):
                return 1e9
            tot += coast[my][mx]; n += 1
        return tot / max(1, n)

    best = None
    for tx in range(-180, 101, 20):
        for tz in range(60, 381, 20):
            for dist in (60, 90, 120, 160, 210, 270):
                c = cost(tx, tz, dist)
                if best is None or c < best[0]:
                    best = (c, tx, tz, dist)
    print('coarse best', best)
    c0, bx, bz, bd = best
    for step in (10, 4, 2):
        cands = []
        for tx in range(bx - step * 2, bx + step * 2 + 1, step):
            for tz in range(bz - step * 2, bz + step * 2 + 1, step):
                for dist in range(max(40, bd - step * 3), bd + step * 3 + 1, max(1, step)):
                    cands.append((cost(tx, tz, dist), tx, tz, dist))
        cands.sort()
        c0, bx, bz, bd = cands[0]
        print('refine', step, '->', round(c0, 2), bx, bz, bd)

    # Map the line with the fitted camera and smooth it hard: the hand-drawn line is coarse and the
    # perspective fit is only good to a few pixels.
    cols = {}
    for sx, sy in line:
        p = unproject(sx, sy, bx, bz, bd, W, H)
        if p is None:
            continue
        mx = int((p[0] / MAP_W + 0.5) * MASK_W)
        my = int((p[1] / MAP_D + 0.5) * MASK_H)
        if 0 <= mx < MASK_W and 0 <= my < MASK_H:
            cols.setdefault(mx, []).append(my)
    ys = {x: sum(v) / len(v) for x, v in cols.items()}
    xs = sorted(ys)
    # Fill the gaps between mapped columns by interpolation, then smooth with a moving average.
    if len(xs) > 4:
        full = {}
        for i, x in enumerate(xs):
            if i == 0:
                for xx in range(xs[0], xs[-1] + 1):
                    full[xx] = ys[x]
                continue
            x0, x1 = xs[i-1], x
            for xx in range(x0, x1 + 1):
                t = (xx - x0) / max(1, (x1 - x0))
                full[xx] = ys[x0] + (ys[x1] - ys[x0]) * t
        sm = {}
        keys = sorted(full)
        for i, x in enumerate(keys):
            lo, hi = max(0, i-6), min(len(keys)-1, i+6)
            sm[x] = sum(full[keys[j]] for j in range(lo, hi+1)) / (hi-lo+1)
        ys = sm
        xs = sorted(ys)
    print('mapped line: %d columns, x %d..%d' % (len(xs), xs[0], xs[-1]))

    mask = Image.open(MASK).convert('L')
    mp = mask.load()
    before = mask.copy()
    # The map's own coastline per column, so the new line can blend back into it at both ends.
    own = {}
    for x in range(MASK_W):
        y = 0
        for yy in range(MASK_H - 1, -1, -1):
            if mp[x, yy] > 127:
                y = yy; break
        own[x] = y
    BLEND = 12
    CAP = 300            # never cut into Florida or Georgia's coast: that starts around x 315
    cut = {}
    for x in xs:
        if x <= CAP:
            cut[x] = ys[x]
    xs = sorted(cut)
    x0, x1 = xs[0], xs[-1]
    for x in range(x0 - BLEND, x0):
        t = (x - (x0 - BLEND)) / BLEND
        cut[x] = own.get(x0, ys[x0]) + (ys[x0] - own.get(x0, ys[x0])) * t
    for x in range(x1 + 1, x1 + BLEND + 1):
        t = (x - x1) / BLEND
        cut[x] = ys[x1] + (own.get(x1 + BLEND, ys[x1]) - ys[x1]) * t
    for x, y in cut.items():
        yy = int(round(y))
        if 0 <= yy < MASK_H:
            for y2 in range(yy, MASK_H):
                mp[x, y2] = 0

    side = Image.new('RGB', (before.width * 2 + 20, before.height), (20, 20, 20))
    side.paste(before.convert('RGB'), (0, 0)); side.paste(mask.convert('RGB'), (before.width + 20, 0))
    dr = ImageDraw.Draw(side)
    for x, y in cut.items():
        dr.point((x + before.width + 20, int(round(y))), fill=(255, 40, 40))
    y0 = int(0.70 * before.height)
    side.crop((0, y0, side.width, before.height)).save('/tmp/coast-preview.png')
    print('preview written to /tmp/coast-preview.png')
    if '--apply' in sys.argv:
        mask.save(MASK)
        print('applied to', MASK)


if __name__ == '__main__':
    main()
