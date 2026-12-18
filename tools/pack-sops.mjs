// Pass the directory containing arc.obj, fracture.obj and discharge.obj.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

function readObj(file) {
  const p = [],
    f = []
  let inside = false
  for (const line of readFileSync(join(process.argv[2] || 'art/houdini', file + '.obj'), 'utf8').split('\n')) {
    const [op, ...args] = line.trim().split(/\s+/)
    if (op === 'g') inside = args.includes('inside')
    if (op === 'v') p.push(args.map(Number))
    if (op === 'f') {
      assert.equal(args.length, 3, 'Triangulate the geometry before export')
      f.push([...args.map((s) => parseInt(s, 10) - 1), +inside])
    }
  }
  assert.ok(p.length > 1 && p.length < 65536)
  return { p, f }
}

const arc = readObj('arc'),
  path = readObj('discharge'),
  rock = readObj('fracture')
// Houdini leaves shared points within a cell and duplicates boundary points between cells.
const parent = rock.p.map((_, i) => i)
function root(i) {
  while (i !== parent[i]) {
    parent[i] = parent[parent[i]]
    i = parent[i]
  }
  return i
}
for (const [a, b, c] of rock.f) {
  parent[root(b)] = root(a)
  parent[root(c)] = root(a)
}
const ids = new Map()
const pieces = parent.map((_, i) => {
  if (!ids.has(root(i))) ids.set(root(i), ids.size)
  return ids.get(root(i))
})
assert.equal(ids.size, 124, 'Check that the fracture is disconnected')
const data = [0x5049, 1, arc.p.length, arc.f.length, path.p.length, rock.p.length, rock.f.length, ids.size]
const signed = (x) => {
  const n = Math.round(x * 32760)
  assert.ok(Math.abs(n) < 32768)
  return n & 65535
}
for (const [x, y, z] of arc.p) data.push(signed(x), signed(y), signed(z))
for (const [a, b, c] of arc.f) data.push(a, b, c)
for (const [, y, z] of path.p) data.push(signed(y), signed(z))
for (const [i, [x, y, z]] of rock.p.entries()) data.push(signed(x / 5), signed(y), signed(z), pieces[i])
for (const face of rock.f) data.push(...face)
const bytes = Buffer.alloc(data.length * 2)
data.forEach((n, i) => bytes.writeUInt16LE(n, 2 * i))
writeFileSync('public/assets/impact.bin', bytes)
console.log(
  ids.size,
  'pieces,',
  arc.f.length,
  'ribbon triangles,',
  path.p.length,
  'noise samples,',
  bytes.length,
  'bytes'
)
