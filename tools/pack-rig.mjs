// Merge the Sculta GLB parts by actor. Each vertex belongs to a single articulated plate.
// A small material table plus joint transforms keeps the complete character at one draw.
import { writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { Matrix4, Matrix3, Vector3, Quaternion } from 'three'

export function pack(rigs) {
  const files = [],
    info = []
  const palette = rigs[0].palette
  for (const { id, glb, origins, upper, lower } of rigs) {
    const length = glb.readUInt32LE(12)
    const json = JSON.parse(glb.toString('utf8', 20, 20 + length))
    const read = (n) => {
      const a = json.accessors[n],
        view = json.bufferViews[a.bufferView]
      const Type = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType]
      return new Type(
        glb.buffer,
        glb.byteOffset + 28 + length + (view.byteOffset || 0) + (a.byteOffset || 0),
        a.count * (a.type === 'VEC3' ? 3 : 1)
      )
    }
    const verts = [],
      indices = []
    for (const node of json.nodes) {
      const joint = node.name.split('_')[0]
      const t = new Vector3(...(node.translation || [0, 0, 0]))
      const q = new Quaternion(...(node.rotation || [0, 0, 0, 1]))
      const scale = new Vector3(...(node.scale || [1, 1, 1]))
      const transform = node.matrix ? new Matrix4().fromArray(node.matrix) : new Matrix4().compose(t, q, scale)
      const normalTransform = new Matrix3().getNormalMatrix(transform)
      const bone = Object.keys(origins).indexOf(joint)
      assert(bone >= 0)
      for (const primitive of json.meshes[node.mesh].primitives) {
        const material = Object.keys(palette).indexOf(json.materials[primitive.material].name)
        assert(material >= 0)
        const p = read(primitive.attributes.POSITION),
          norm = read(primitive.attributes.NORMAL)
        const ids = read(primitive.indices)
        const flip = transform.determinant() < 0
        for (let i = 0; i < ids.length; i += 3) {
          for (const k of flip ? [0, 2, 1] : [0, 1, 2]) indices.push(verts.length + ids[i + k])
        }
        for (let i = 0; i < p.length; i += 3) {
          const v = Buffer.alloc(12)
          const pt = new Vector3().fromArray(p, i).applyMatrix4(transform).toArray()
          const normal = new Vector3().fromArray(norm, i).applyNormalMatrix(normalTransform).toArray()
          for (let k = 0; k < 3; k++) {
            v.writeInt16LE(Math.round(12000 * (pt[k] - origins[joint][k])), k * 2)
            v.writeInt8(Math.round(127 * normal[k]), 6 + k)
          }
          v[9] = material
          v[10] = bone
          verts.push(v)
        }
      }
    }
    assert(verts.length < 65536)
    const idx = Buffer.alloc(indices.length * 2)
    indices.forEach((n, i) => idx.writeUInt16LE(n, i * 2))
    files.push(...verts, idx)
    info.push({ id, origins, upper, lower, vertices: verts.length, indices: indices.length })
    console.log(id, verts.length, 'vertices,', indices.length / 3, 'triangles')
  }
  const header = Buffer.from(JSON.stringify({ palette, rigs: info }))
  const prefix = Buffer.alloc(4)
  prefix.writeUInt32LE(header.length)
  writeFileSync('public/assets/duel.bin', Buffer.concat([prefix, header, ...files]))
}
