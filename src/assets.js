import * as T from 'three'
import { V } from './timeline.js'
import { mediaURL } from './media.js'

export async function loadAssets() {
  const get = async (file) => {
    const response = await fetch(mediaURL(file))
    if (!response.ok) throw Error(file + ' ' + response.status)
    return response.arrayBuffer()
  }
  const [rigs, sops] = await Promise.all([get('duel.bin'), get('impact.bin')])
  return { rigs: readRigs(rigs), ...readSops(sops) }
}

export function readRigs(buffer) {
  const view = new DataView(buffer)
  const headerSize = view.getUint32(0, true)
  const { rigs, palette } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerSize)))
  const colors = Object.entries(palette).map(([key, [hex, metal, rough]]) => {
    const c = new T.Color('#' + hex)
    const glow = key === 'ice' ? 2.7 : key === 'fire' ? 2.1 : key === 'edge' ? 0.42 : 0
    return [c.r, c.g, c.b, metal, rough, glow]
  })
  let offset = 4 + headerSize
  for (const actor of rigs) {
    const n = actor.vertices
    const pos = new Float32Array(n * 3),
      norm = new Float32Array(n * 3)
    const color = new Float32Array(n * 3),
      surface = new Float32Array(n * 4)
    for (let i = 0; i < n; i++, offset += 12) {
      const mat = colors[view.getUint8(offset + 9)]
      for (let c = 0; c < 3; c++) {
        pos[3 * i + c] = view.getInt16(offset + c * 2, true) / 12000
        norm[3 * i + c] = view.getInt8(offset + 6 + c) / 127
        color[3 * i + c] = mat[c]
        surface[4 * i + c] = mat[c + 3]
      }
      surface[4 * i + 3] = view.getUint8(offset + 10)
    }
    const index = new Uint16Array(actor.indices)
    for (let i = 0; i < index.length; i++, offset += 2) index[i] = view.getUint16(offset, true)
    const g = (actor.geometry = new T.BufferGeometry())
    g.setAttribute('position', new T.BufferAttribute(pos, 3))
    g.setAttribute('normal', new T.BufferAttribute(norm, 3))
    g.setAttribute('tint', new T.BufferAttribute(color, 3))
    g.setAttribute('surface', new T.BufferAttribute(surface, 4))
    g.setIndex(new T.BufferAttribute(index, 1))
  }
  if (offset !== buffer.byteLength) throw Error('Unknown rig format')
  return rigs
}

export function readSops(buffer) {
  const data = new Uint16Array(buffer)
  const [magic, version, na, nf, np, ns, nt, nc] = data
  if (magic !== 0x5049 || version !== 1) throw Error('Unknown SOP cache')
  let k = 8
  const read = () => ((data[k++] << 16) >> 16) / 32760
  const arc = new T.BufferGeometry()
  const positions = new Float32Array(na * 3)
  // Convert the open 336 degree rail into normalised angle, inset and camber.
  for (let i = 0; i < na; i++) {
    const x = read(),
      y = read(),
      z = read()
    positions[3 * i] = 0.5 - Math.atan2(y, x) / ((336 * Math.PI) / 180)
    positions[3 * i + 1] = (1 - Math.hypot(x, y)) / 0.38
    positions[3 * i + 2] = z
  }
  arc.setAttribute('position', new T.BufferAttribute(positions, 3))
  arc.setIndex(new T.BufferAttribute(data.slice(k, k + nf * 3), 1))
  k += nf * 3
  const path = Array.from({ length: np }, () => [read(), read()])
  const cells = Array.from({ length: nc }, () => ({ origin: V(), count: 0, triangles: [] }))
  const points = []
  for (let i = 0; i < ns; i++) {
    const v = V(read() * 5, read(), read()),
      cell = cells[data[k++]]
    cell.origin.add(v)
    cell.count++
    points.push({ v, cell })
  }
  for (const c of cells) c.origin.divideScalar(c.count)
  for (let i = 0; i < nt; i++) {
    const a = points[data[k++]],
      b = points[data[k++]],
      c = points[data[k++]],
      inside = data[k++]
    a.cell.triangles.push({ verts: [a.v, b.v, c.v], inside })
  }
  if (k !== data.length) throw Error('Invalid SOP cache size')
  return { arc, path, cells }
}
