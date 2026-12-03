// Rewrite tools/reference/ne-overrides.json in the canonical shape: one block per colony,
// ten points to a line. The file had accumulated duplicate blocks from hand-measuring, which
// JSON silently collapsed to the last one - this makes the file match what the map uses.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const FILE = path.join(ROOT, 'tools', 'reference', 'ne-overrides.json')
const obj = JSON.parse(fs.readFileSync(FILE, 'utf8'))

const parts = []
for (const [key, val] of Object.entries(obj)) {
  if (key.startsWith('//') || !Array.isArray(val)) { parts.push('  ' + JSON.stringify(key) + ': ' + JSON.stringify(val)); continue }
  const rows = []
  for (let i = 0; i < val.length; i += 10) rows.push('    ' + val.slice(i, i + 10).map((q) => '[' + q[0] + ',' + q[1] + ']').join(','))
  parts.push('  ' + JSON.stringify(key) + ': [\n' + rows.join(',\n') + '\n  ]')
}
fs.writeFileSync(FILE, '{\n' + parts.join(',\n') + '\n}\n')
console.log('normalised', FILE)
