#!/usr/bin/env python3
"""Render the procedural western half of the continent for the map editor.

The owner's scanned map is cropped at Texas, so the land west of the sheet is procedural: the Gulf
coast ring plus the best-guess Pacific coast. This renders that region exactly as the game's
rules decide it, so the editor can show it and the owner can draw a new western coastline on it.

  python3 tools/west-preview.py
"""
import math, re
from PIL import Image, ImageDraw

ROOT = __import__('os').path.dirname(__import__('os').path.dirname(__file__.path)) if False else '/data/games/1776TheRoadToIndependence-3D'
OUT = ROOT + '/tools/reference/west-preview.png'
# The region west of the sheet, in sheet units.
U0, U1 = -2.05, 0.0
V0, V1 = -0.2, 1.15
# Half the sheet's own resolution: 850 px per u unit and 1990 px per v unit on the sheet.
SCALE_X, SCALE_Y = 425, 995
MASK_W, MASK_H = 850, 1990

src = open(ROOT + '/game/src/mapGeometry.ts').read()
line = [l for l in src.splitlines() if l.startswith('export const GULF_WEST_RING')][0]
arr = line[line.index('= ['):]; arr = arr[arr.index('['):]; arr = arr[:arr.rindex(']') + 1]
ring = eval(arr)


def in_ring(u, v):
    c = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]; xj, yj = ring[j]
        if ((yi > v) != (yj > v)) and (u < (xj - xi) * (v - yi) / (yj - yi) + xi):
            c = not c
        j = i
    return c


def pacific_u(v):
    bulge = -0.12 * math.exp(-((v - 0.33) / 0.16) ** 2)
    base = -1.42 + 0.10 * min(1, max(0, (v - 0.30) / 0.35))
    return base + bulge + 0.03 * math.sin(v * 9.3 + 2.1) + 0.015 * math.sin(v * 21.7 + 0.4)


def land(u, v):
    ir = u < 0 and in_ring(u, v)
    pac = (u - pacific_u(v)) > 0
    # South of the Gulf latitudes Mexico's own coast bounds the land; north of them the Pacific
    # coast does. One at a time, or the Gulf fills with land.
    if v >= 0.80:
        return ir
    return pac


W = int((U1 - U0) * SCALE_X)
H = int((V1 - V0) * SCALE_Y)
im = Image.new('RGB', (W, H), (58, 92, 124))     # sea
dr = ImageDraw.Draw(im)
for py in range(H):
    v = V0 + py / H * (V1 - V0)
    for px in range(W):
        u = U0 + px / W * (U1 - U0)
        if land(u, v):
            im.putpixel((px, py), (166, 158, 96))
# The sheet's western edge, so it is obvious where the scanned map picks up.
edge_x = int((0.0 - U0) * SCALE_X)
dr.line([(edge_x, 0), (edge_x, H)], fill=(230, 210, 150), width=3)
im.save(OUT)
print('wrote', OUT, im.size, 'sheet x from', int(U0 * MASK_W), 'to', int(U1 * MASK_W))
