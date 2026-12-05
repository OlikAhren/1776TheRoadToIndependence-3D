// A small local map editor for the 1776 game.
//
//   node tools/map-editor/server.mjs          # serves http://127.0.0.1:5177/
//
// What it is for: the owner edits the map themselves - colours, border ink and width, and
// the shape of any colony's outline - without going through an agent. Two tabs:
//
//   Colours  : writes game/public/palette.json. The game reads that file at runtime, so a
//               colour change is live on the next reload of the preview, with no build.
//   Borders  : draws a new outline for a colony over the owner's scanned map. The drawing is
//               written to tools/reference/ne-overrides.json in reference-image pixels, and the
//               generator (tools/emit-1776-map.mjs) turns it into the game's geometry.
//
// Everything it writes is plain git-tracked text, so every change is reviewable and undoable.
import http from 'http'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { execFile } from 'child_process'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..', '..')
const P = {
  html: path.join(HERE, 'index.html'),
  map: path.join(ROOT, 'tools', 'reference', 'source-map.jpg'),
  colonies: path.join(ROOT, 'tools', 'reference', '1776-colonies.json'),
  overrides: path.join(ROOT, 'tools', 'reference', 'ne-overrides.json'),
  palette: path.join(ROOT, 'game', 'public', 'palette.json'),
  emitter: path.join(ROOT, 'tools', 'emit-1776-map.mjs'),
  mask: path.join(ROOT, 'game', 'public', 'landmask.png'),
  maskRef: path.join(ROOT, 'tools', 'reference', 'landmask.png'),
  westPreview: path.join(ROOT, 'tools', 'reference', 'west-preview.png'),
  geometry: path.join(ROOT, 'game', 'src', 'mapGeometry.ts'),
  game: path.join(ROOT, 'game'),
}
const PORT = Number(process.env.MAP_EDITOR_PORT || 5177)
// Localhost by default: the editor can commit and push with the repository's deploy key.
// Set MAP_EDITOR_HOST=0.0.0.0 only on a network you trust.
const HOST = process.env.MAP_EDITOR_HOST || '127.0.0.1'
// The 3D repo's remote is git@github.com-3d:..., and ~/.ssh/config maps that alias to the
// 3D repo's deploy key. Do NOT override ssh here: `-F /dev/null` throws the config away, so
// the alias cannot be resolved and the push fails with "Could not resolve hostname github.com-3d".
// Set MAP_EDITOR_SSH to override deliberately.

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' })
  res.end(body)
}
const json = (res, code, obj) => send(res, code, JSON.stringify(obj))
const readJson = (p, fallback) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')) } catch { return fallback } }
const writeJson = (p, v) => fs.writeFileSync(p, JSON.stringify(v, null, 2) + '\n')

/**
 * Write the overrides file from its parsed contents, in a canonical shape:
 * one block per colony, points ten to a line.
 *
 * The file used to be edited as text (replace one colony's block in place). That was fragile:
 * the file had accumulated duplicate blocks from hand-measuring, JSON keeps only the LAST
 * one, and a text edit touched the FIRST - so an edit could silently do nothing, and the
 * text surgery could even produce invalid JSON. Parsing and re-writing keeps the file, the
 * editor and the map generator in agreement.
 */
function formatOverrides(obj) {
  const parts = []
  for (const [key, val] of Object.entries(obj)) {
    if (key.startsWith('//') || !Array.isArray(val)) {
      parts.push('  ' + JSON.stringify(key) + ': ' + JSON.stringify(val))
      continue
    }
    const rows = []
    for (let i = 0; i < val.length; i += 10) {
      rows.push('    ' + val.slice(i, i + 10).map((q) => '[' + q[0] + ',' + q[1] + ']').join(','))
    }
    parts.push('  ' + JSON.stringify(key) + ': [\n' + rows.join(',\n') + '\n  ]')
  }
  return '{\n' + parts.join(',\n') + '\n}\n'
}

function writeOverrides(path, name, points) {
  const obj = readJson(path, {})
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('the overrides file is not valid JSON')
  if (points === null) delete obj[name]
  else obj[name] = points
  fs.writeFileSync(path, formatOverrides(obj))
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = ''
    req.on('data', (c) => { data += c; if (data.length > 8e6) req.destroy() })
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')) } catch (e) { reject(e) } })
    req.on('error', reject)
  })
}

function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { cwd: opts.cwd || ROOT, env: { ...process.env, ...(opts.env || {}) }, timeout: opts.timeout || 300000, maxBuffer: 8e6 },
      (err, stdout, stderr) => resolve({ ok: !err, code: err?.code ?? 0, stdout: String(stdout), stderr: String(stderr) }))
  })
}

function state() {
  const traced = readJson(P.colonies, { crop: [0, 0, 850, 1990], colonies: [] })
  const overrides = readJson(P.overrides, {})
  const palette = readJson(P.palette, null)
  // The western closing edge of the Gulf coast ring, and the Gulf coast curve itself (the Mexican
  // shore, which lies west of the scanned sheet). Both are handed to the editor as editable
  // points, in the sheet's own pixel space.
  let westCoast = [], gulfCoast = []
  try {
    const geo = fs.readFileSync(P.geometry, 'utf8')
    const m = geo.match(/export const GULF_WEST_RING[^=]*=\s*\[([\s\S]*?)\]\s*\n/)
    if (m) {
      const body = m[1]
      const at = body.indexOf('[-1.34353,1.01432]')
      if (at >= 0) {
        const tail = body.slice(at + '[-1.34353,1.01432]'.length)
        westCoast = (tail.match(/\[[-\d.]+,[-\d.]+\]/g) || [])
          .map((s) => s.slice(1, -1).split(',').map(Number))
          .filter((p) => p.length === 2 && !Number.isNaN(p[0]))
          .filter((p) => !(p[0] === 0 && p[1] === 0))
      }
      const nums = (body.match(/\[[-\d.]+,[-\d.]+\]/g) || []).map((s) => s.slice(1, -1).split(',').map(Number))
      // The Mexican shore: from the sheet's western edge down to the ring's western end.
      const start = nums.findIndex((p) => Math.abs(p[0]) < 1e-9 && Math.abs(p[1] - 0.84573) < 1e-4)
      const end = nums.findIndex((p) => Math.abs(p[0] + 1.34353) < 1e-4 && Math.abs(p[1] - 1.01432) < 1e-4)
      if (start >= 0 && end > start) {
        gulfCoast = nums.slice(start, end + 1).map(([u, v]) => [u * 850, v * 1990])
      }
    }
  } catch (e) { /* the editor can still run without it */ }
  return {
    crop: traced.crop || [0, 0, 850, 1990],
    colonies: (traced.colonies || []).map((c) => ({
      name: c.name,
      traced: c.points || [],
      override: overrides[c.name] || null,
    })),
    palette,
    overrides,
    westCoast,
    gulfCoast,
    mapExists: fs.existsSync(P.map),
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost')
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      return send(res, 200, fs.readFileSync(P.html), 'text/html; charset=utf-8')
    }
    if (req.method === 'GET' && url.pathname === '/map.jpg') {
      if (!fs.existsSync(P.map)) return json(res, 404, { error: 'source map missing' })
      return send(res, 200, fs.readFileSync(P.map), 'image/jpeg')
    }
    if (req.method === 'GET' && url.pathname === '/api/state') return json(res, 200, state())

    // The land mask (the land/sea boundary) as a PNG, so the editor can draw over the coastline.
    if (req.method === 'GET' && url.pathname === '/mask.png') {
      if (!fs.existsSync(P.mask)) return send(res, 404, 'mask missing', 'text/plain')
      return send(res, 200, fs.readFileSync(P.mask), 'image/png')
    }

    // The procedural western half of the continent (off the left of the scanned sheet), so the
    // owner can draw a coastline there too.
    if (req.method === 'GET' && url.pathname === '/west.png') {
      if (!fs.existsSync(P.westPreview)) return send(res, 404, 'west preview missing', 'text/plain')
      return send(res, 200, fs.readFileSync(P.westPreview), 'image/png')
    }

    // The owner drew a new coastline; the browser did the pixel work and sends the finished mask.
    if (req.method === 'POST' && url.pathname === '/api/coastline') {
      const body = await readBody(req)
      // Points west of the sheet (x < 0) describe the Mexican Gulf shore, which lives in the
      // coastline ring rather than in the mask.
      const westPts = (body.points || []).filter((p) => Number(p[0]) < 0).map((p) => [Math.round(p[0] / 850 * 1000) / 1000, Math.round(p[1] / 1990 * 1000) / 1000])
      if (westPts.length >= 2) {
        let src = fs.readFileSync(P.geometry, 'utf8')
        const m = src.match(/export const GULF_WEST_RING[^=]*=\s*\[([\s\S]*?)\]\s*\n/)
        if (m) {
          const nums = (m[1].match(/\[[-\d.]+,[-\d.]+\]/g) || []).map((s) => s.slice(1, -1).split(',').map(Number))
          const start = nums.findIndex((p) => Math.abs(p[0]) < 1e-9 && Math.abs(p[1] - 0.84573) < 1e-4)
          const end = nums.findIndex((p) => Math.abs(p[0] + 1.34353) < 1e-4 && Math.abs(p[1] - 1.01432) < 1e-4)
          if (start >= 0 && end > start) {
            const next = '[' + nums.slice(0, start + 1)
              .concat(westPts)
              .concat(nums.slice(end))
              .map((p) => '[' + p[0] + ',' + p[1] + ']').join(',') + ']'
            src = src.replace(m[0], 'export const GULF_WEST_RING: [number, number][] = ' + next)
            fs.writeFileSync(P.geometry, src)
            const gw = path.join(ROOT, 'tools', 'reference', 'gulf-west.json')
            try {
              const g = readJson(gw, null)
              if (g && Array.isArray(g.ring)) {
                const nums2 = g.ring
                const s2 = nums2.findIndex((p) => Math.abs(p[0]) < 1e-9 && Math.abs(p[1] - 0.84573) < 1e-4)
                const e2 = nums2.findIndex((p) => Math.abs(p[0] + 1.34353) < 1e-4 && Math.abs(p[1] - 1.01432) < 1e-4)
                if (s2 >= 0 && e2 > s2) {
                  g.ring = nums2.slice(0, s2 + 1).concat(westPts).concat(nums2.slice(e2))
                  writeJson(gw, g)
                }
              }
            } catch (e) { /* mapGeometry.ts is still updated */ }
            await run('python3', [path.join(ROOT, 'tools', 'west-preview.py')])
          }
        }
      }
      const data = String(body.png || '')
      const m = data.match(/^data:image\/png;base64,(.+)$/)
      if (!m) return json(res, 400, { error: 'expected a PNG data url' })
      const bytes = Buffer.from(m[1], 'base64')
      if (bytes.length < 1000) return json(res, 400, { error: 'the PNG looks empty' })
      // The generator's SOURCE file is the authority: it copies tools/reference/landmask.png over
      // game/public/landmask.png on every publish, so a save that only touched the game copy
      // would be silently undone by the next publish.
      fs.writeFileSync(P.maskRef, bytes)
      fs.writeFileSync(P.mask, bytes)
      // Keep the built site in step so the preview shows it without a rebuild.
      const built = path.join(P.game, 'dist', 'landmask.png')
      if (fs.existsSync(path.dirname(built))) fs.writeFileSync(built, bytes)
      console.log('[coastline] mask updated (' + bytes.length + ' bytes) at ' + new Date().toISOString())
      return json(res, 200, { ok: true, bytes: bytes.length, west: westPts.length })
    }

    // The western (off-sheet) coastline: a polyline that becomes the ring's closing edge.
    if (req.method === 'POST' && url.pathname === '/api/west-coast') {
      const body = await readBody(req)
      const pts = (body.points || []).map((p) => [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000])
      if (pts.length < 2) return json(res, 400, { error: 'the western coast needs at least two points' })
      let src = fs.readFileSync(P.geometry, 'utf8')
      const m = src.match(/export const GULF_WEST_RING[^=]*=\s*\[([\s\S]*?)\]\s*\n/)
      if (!m) return json(res, 500, { error: 'could not find GULF_WEST_RING in mapGeometry.ts' })
      const bodyTxt = m[1]
      // The ring is: [0,0], the Gulf coast curve, then the western closing edge back to [0,0].
      // Keep the coast curve and replace everything after it with the newly drawn edge.
      const coastEnd = bodyTxt.indexOf('[-1.34353,1.01432]')
      if (coastEnd < 0) return json(res, 500, { error: 'could not find the end of the Gulf coast curve' })
      const coastPart = bodyTxt.slice(0, coastEnd + '[-1.34353,1.01432]'.length)
      const edge = pts.map((p) => '[' + p[0] + ',' + p[1] + ']').join(',')
      const next = coastPart + ',' + edge + ',[0,0]]'
      src = src.replace(m[0], 'export const GULF_WEST_RING: [number, number][] = [' + next)
      fs.writeFileSync(P.geometry, src)
      // The generator's source file is the authority: update it too, or the next publish from the
      // editor would regenerate the old edge and undo this drawing.
      const gw = path.join(ROOT, 'tools', 'reference', 'gulf-west.json')
      try {
        const g = readJson(gw, null)
        if (g && Array.isArray(g.ring)) {
          const cut = g.ring.findIndex((p) => p[0] === -1.34353 && p[1] === 1.01432)
          if (cut >= 0) {
            g.ring = g.ring.slice(0, cut + 1).concat(pts.map((p) => [p[0], p[1]])).concat([[0, 0]])
            writeJson(gw, g)
          }
        }
      } catch (e) { /* mapGeometry.ts is still updated */ }
      // Refresh the preview the owner draws on, so it always matches the map.
      await run('python3', [path.join(ROOT, 'tools', 'west-preview.py')])
      console.log('[west-coast] ring updated with ' + pts.length + ' points at ' + new Date().toISOString())
      return json(res, 200, { ok: true, points: pts.length })
    }

    if (req.method === 'POST' && url.pathname === '/api/palette') {
      const body = await readBody(req)
      const cur = readJson(P.palette, {})
      const next = { ...cur, ...body, groups: { ...(cur.groups || {}), ...(body.groups || {}) }, border: { ...(cur.border || {}), ...(body.border || {}) } }
      writeJson(P.palette, next)
      // Also drop it into the built site, so the preview picks the colours up on the next
      // reload without a rebuild. (The live site gets them when the change is published.)
      const built = path.join(P.game, 'dist', 'palette.json')
      if (fs.existsSync(path.dirname(built))) writeJson(built, next)
      return json(res, 200, { ok: true, palette: next })
    }

    if (req.method === 'POST' && url.pathname === '/api/overrides') {
      const body = await readBody(req)
      const name = String(body.name || '')
      if (!name) return json(res, 400, { error: 'no colony name' })
      const overrides = readJson(P.overrides, {})
      if (body.points === null) delete overrides[name]
      else {
        const pts = (body.points || []).map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10])
        if (pts.length < 3) return json(res, 400, { error: 'an outline needs at least three points' })
        overrides[name] = pts
      }
      console.log('[overrides] ' + name + ' points=' + (body.points === null ? 'null' : body.points.length) + ' at ' + new Date().toISOString())
      writeOverrides(P.overrides, name, body.points === null ? null : overrides[name])
      const check = readJson(P.overrides, {})
      console.log('[overrides] file now has: ' + Object.keys(check).filter((k) => !k.startsWith('//')).join(', '))
      return json(res, 200, { ok: true, overrides })
    }

    if (req.method === 'POST' && url.pathname === '/api/build') {
      const emit = await run('node', [P.emitter])
      if (!emit.ok) return json(res, 500, { error: 'generator failed', stdout: emit.stdout, stderr: emit.stderr })
      const build = await run('npm', ['run', 'build'], { cwd: P.game })
      if (!build.ok) return json(res, 500, { error: 'build failed', stdout: build.stdout, stderr: build.stderr })
      const out = (build.stdout || '').split('\n').filter((l) => /dist\/|built in|error/i.test(l)).join('\n')
      return json(res, 200, { ok: true, summary: out })
    }

    if (req.method === 'POST' && url.pathname === '/api/publish') {
      const body = await readBody(req)
      const msg = String(body.message || 'Map edit from the map editor')
      const add = await run('git', ['add', '-A'])
      const status = await run('git', ['status', '--porcelain'])
      let committed = false
      if (status.stdout.trim()) {
        const commit = await run('git', ['commit', '-m', msg])
        if (!commit.ok) return json(res, 500, { error: 'commit failed', stderr: commit.stderr })
        committed = true
      }
      const sshEnv = process.env.MAP_EDITOR_SSH ? { GIT_SSH_COMMAND: process.env.MAP_EDITOR_SSH } : {}
      const push = await run('git', ['push', 'origin', 'HEAD'], { env: sshEnv })
      if (!push.ok) return json(res, 500, { error: 'push failed', stdout: push.stdout, stderr: push.stderr })
      return json(res, 200, { ok: true, committed, pushed: true })
    }

    return json(res, 404, { error: 'not found' })
  } catch (e) {
    return json(res, 500, { error: String(e && e.message ? e.message : e) })
  }
})

server.listen(PORT, HOST, () => {
  console.log(`map editor on http://${HOST}:${PORT}/`)
})
