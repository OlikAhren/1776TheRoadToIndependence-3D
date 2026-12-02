// Crack following: trace the exact boundary between filled and empty pixels.
export function crackLoops(W, H, mask) {
  const filled = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 0 : mask[y * W + x]
  const edges = []
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!filled(x, y)) continue
    if (!filled(x, y - 1)) edges.push([[x, y], [x + 1, y]])
    if (!filled(x + 1, y)) edges.push([[x + 1, y], [x + 1, y + 1]])
    if (!filled(x, y + 1)) edges.push([[x + 1, y + 1], [x, y + 1]])
    if (!filled(x - 1, y)) edges.push([[x, y + 1], [x, y]])
  }
  const key = p => p[0] + ',' + p[1]
  const map = new Map()
  for (const e of edges) {
    const k = key(e[0])
    if (!map.has(k)) map.set(k, [])
    map.get(k).push(e)
  }
  const used = new Set(), loops = []
  for (const e of edges) {
    if (used.has(e)) continue
    const loop = [e[0]]; used.add(e)
    let cur = e[1]
    for (let g = 0; g < 4000000; g++) {
      loop.push(cur)
      const cands = (map.get(key(cur)) || []).filter(c => !used.has(c))
      if (!cands.length) break
      const nxt = cands[0]
      used.add(nxt); cur = nxt[1]
      if (key(cur) === key(loop[0])) { loop.pop(); break }
    }
    if (loop.length > 3) loops.push(loop)
  }
  return loops
}
export const area = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(a / 2) }
export function chaikin(p, r) { for (let k = 0; k < r; k++) { const q = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]
  q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]); q.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]) } p = q } return p }
export function rdp(pts, eps) { if (pts.length < 3) return pts
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1
  const st = [[0, pts.length - 1]]
  while (st.length) { const [a, b] = st.pop(); let max = 0, idx = -1
    const [ax, ay] = pts[a], [bx, by] = pts[b]; const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy)
    for (let i = a + 1; i < b; i++) { const [px, py] = pts[i]
      const dist = len < 1e-9 ? Math.hypot(px - ax, py - ay) : Math.abs((px - ax) * dy - (py - ay) * dx) / len
      if (dist > max) { max = dist; idx = i } }
    if (max > eps && idx > 0) { keep[idx] = 1; st.push([a, idx]); st.push([idx, b]) } }
  return pts.filter((_, i) => keep[i]) }
