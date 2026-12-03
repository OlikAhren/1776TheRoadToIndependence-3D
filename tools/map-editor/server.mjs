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
 * Edit the overrides file as TEXT, so a colony the owner has not touched stays byte-identical
 * (clean git diffs). A colony's ring is replaced in place; a new colony is appended.
 */
function writeOverrides(path, name, points) {
  const raw = fs.existsSync(path) ? fs.readFileSync(path, 'utf8') : '{\n}\n'
  const key = JSON.stringify(name)
  const re = new RegExp('(?:^|\\n)(\\s*' + key.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&') + ': \\[)', 'm')
  const m = raw.match(re)
  if (!points) {
    if (!m) return
    const start = raw.indexOf(m[0]) + (m[0].startsWith('\n') ? 1 : 0)
    const open = raw.indexOf('[', start)
    const close = raw.indexOf('\n  ]', open)
    if (close < 0) return
    const end = close + '\n  ]'.length
    let text = raw.slice(0, start) + raw.slice(end)
    text = text.replace(/,\n(\n\})/, '$1').replace(/\n\n(\n\})/, '$1')
    fs.writeFileSync(path, text)
    return
  }
  const rows = []
  for (let i = 0; i < points.length; i += 10) rows.push('    ' + points.slice(i, i + 10).map((q) => '[' + q[0] + ',' + q[1] + ']').join(','))
  const block = key + ': [\n' + rows.join(',\n') + '\n  ]'
  if (m) {
    const start = raw.indexOf(m[0]) + (m[0].startsWith('\n') ? 1 : 0)
    const open = raw.indexOf('[', start)
    const close = raw.indexOf('\n  ]', open)
    if (close < 0) return
    const end = close + '\n  ]'.length
    const indent = (raw.slice(start, open).match(/^\s*/) || ['  '])[0]
    fs.writeFileSync(path, raw.slice(0, start) + indent + block + raw.slice(end))
    return
  }
  // New colony: append before the closing brace.
  const idx = raw.lastIndexOf('}')
  const head = raw.slice(0, idx).replace(/\s*$/, '')
  const sep = head.trimEnd().endsWith('{') ? '\n' : ',\n'
  fs.writeFileSync(path, head + sep + '  ' + block + '\n}\n')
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
  return {
    crop: traced.crop || [0, 0, 850, 1990],
    colonies: (traced.colonies || []).map((c) => ({
      name: c.name,
      traced: c.points || [],
      override: overrides[c.name] || null,
    })),
    palette,
    overrides,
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
