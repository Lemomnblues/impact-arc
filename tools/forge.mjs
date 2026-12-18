// Generate editable Sculta-Pipe assemblies. Coordinates are metres, Z up, +Y forward.
// The exporter puts them in glTF coordinates (+Y up, -Z forward).
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { pack } from './pack-rig.mjs'

mkdirSync('.checks', { recursive: true })
const palette = {
  silk: ['161d2e', 0.05, 0.75],
  lacquer: ['293549', 0.8, 0.3],
  iron: ['4a5972', 0.79, 0.32],
  steel: ['92a1b6', 0.84, 0.24],
  edge: ['e6eee9', 0.76, 0.21],
  gold: ['d39751', 0.9, 0.3],
  bronze: ['805339', 0.81, 0.36],
  hair: ['d4ddeb', 0.12, 0.64],
  shade: ['8290ac', 0.21, 0.56],
  crimson: ['b42b26', 0.08, 0.68],
  hide: ['563333', 0.1, 0.7],
  muscle: ['865448', 0.16, 0.62],
  stone: ['403943', 0.6, 0.38],
  basalt: ['251e26', 0.39, 0.51],
  ivory: ['d3b398', 0.26, 0.41],
  horn: ['8e6a53', 0.5, 0.4],
  ash: ['b9a69c', 0.16, 0.59],
  fire: ['ff771e', 0.3, 0.35],
  ice: ['77edff', 0.18, 0.38],
  strap: ['392328', 0.06, 0.86]
}
const num = (n) => +n.toFixed(5)
const xyz = (p) => '(' + p.map(num).join(',') + ')'
const delta = (a, b) => a.map((v, k) => v - b[k])
const rad = 180 / Math.PI
const rigs = []
for (const boss of [false, true]) {
  const id = boss ? 'warden' : 'wraith'
  const file = 'art/sculta/' + id + '.sculta'
  const root = [0, 0, 1]
  const origins = {}
  const lines = ['units("m")']
  for (const n of [5, 6, 7, 8, 10, 12, 16]) {
    lines.push(
      'def r' +
        n +
        '(z,w,d,x=0,y=0) = (z, [(x+w*cos(2*pi*i/' +
        n +
        '),y+d*sin(2*pi*i/' +
        n +
        ')) for i in range(' +
        n +
        ')])'
    )
  }
  let bone,
    origin,
    part = 0
  function joint(name, position) {
    bone = name
    origin = position
    origins[name] = [position[0], position[2], -position[1]]
    lines.push('')
  }
  function add(material, shape, suffix = '') {
    const [hex, metal, rough] = palette[material]
    const color = xyz(hex.match(/../g).map((c) => parseInt(c, 16) / 255))
    const name = bone + '_' + (suffix || material) + '_' + part++
    const mat = 'mat("' + material + '", color=' + color + ', metallic=' + metal + ', roughness=' + rough + ')'
    lines.push(name + ' = ' + shape + ' | move' + xyz(origin) + ' | ' + mat)
  }
  function loft(mat, bands, n = 10, tail = '') {
    n = Math.max(n, 8)
    add(mat, 'loft([' + bands.map((b) => 'r' + n + xyz(b)).join(',') + '], segs=' + n + ')' + tail)
  }
  // Revolve a tapered section, then aim it at a given end point.
  function point(mat, from, to, radius, end = 0.002, depth = 1, bend = 0, segments = 7) {
    const [x, y, z] = delta(to, from),
      len = Math.hypot(x, y, z)
    const yaw = Math.atan2(y, x) * rad,
      tilt = Math.atan2(Math.hypot(x, y), z) * rad
    loft(
      mat,
      [
        [0, radius, radius * depth],
        [len * 0.38, radius * 0.86 + end * 0.14, radius * depth * 0.86 + end * 0.14, bend],
        [len, end, end * depth]
      ],
      segments,
      ' | rot' + xyz([0, tilt, yaw]) + ' | move' + xyz(from)
    )
  }
  function band(mat, z, w, d, h, x = 0, y = 0, n = 12) {
    loft(
      mat,
      [
        [z - h / 2, w * 0.96, d * 0.96, x, y],
        [z - h * 0.23, w, d, x, y],
        [z + h * 0.5, w * 0.97, d * 0.97, x, y]
      ],
      n
    )
  }
  function gem(mat, at, w, d, h) {
    const [x, y, z] = at
    loft(
      mat,
      [
        [z - h, 0.001, 0.001, x, y],
        [z, w, d, x, y],
        [z + h, 0.001, 0.001, x, y]
      ],
      6
    )
  }
  const signs = [-1, 1]
  joint('spine', root)
  if (!boss) {
    loft(
      'silk',
      [
        [-0.095, 0.152, 0.102],
        [0.04, 0.147, 0.1],
        [0.205, 0.125, 0.093],
        [0.395, 0.187, 0.117],
        [0.55, 0.221, 0.119],
        [0.636, 0.11, 0.082],
        [0.685, 0.085, 0.077]
      ],
      12
    )
    loft(
      'lacquer',
      [
        [0.23, 0.13, 0.102],
        [0.37, 0.187, 0.132, 0, 0.013],
        [0.5, 0.218, 0.14, 0, 0.011],
        [0.578, 0.206, 0.107],
        [0.631, 0.13, 0.092]
      ],
      12
    )
    for (let i = 0; i < 3; i++) {
      const z = 0.142 + i * 0.069,
        w = 0.135 + i * 0.01
      loft(
        'iron',
        [
          [z, w, 0.108],
          [z + 0.035, w + 0.016, 0.118],
          [z + 0.067, w + 0.008, 0.103]
        ],
        12
      )
      band(i === 2 ? 'gold' : 'lacquer', z + 0.01, w + 0.008, 0.111, 0.011)
    }
    for (const s of signs) {
      for (let i = 0; i < 3; i++) {
        const m = i * 0.052
        point(
          i === 2 ? 'steel' : 'iron',
          [s * (0.177 + i * 0.01), 0.049, 0.396 + m],
          [s * 0.004, 0.152, 0.31 + m],
          0.032,
          0.011,
          0.43,
          0.012
        )
      }
      point('gold', [s * 0.208, 0.058, 0.56], [s * 0.02, 0.158, 0.417], 0.009, 0.004, 0.8)
      point('steel', [s * 0.204, -0.028, 0.556], [s * 0.035, -0.132, 0.29], 0.025, 0.005, 0.49)
      point('iron', [s * 0.165, -0.032, 0.6], [s * 0.014, -0.138, 0.375], 0.049, 0.006, 0.42)
    }
    gem('gold', [0, 0.159, 0.443], 0.046, 0.025, 0.082)
    gem('ice', [0, 0.18, 0.45], 0.015, 0.009, 0.042)
    band('crimson', 0.62, 0.159, 0.128, 0.078, 0, -0.005)
    band('crimson', 0.66, 0.141, 0.13, 0.044, 0, -0.018)
    band('gold', 0.655, 0.145, 0.128, 0.009, 0, -0.018)
  } else {
    loft(
      'hide',
      [
        [-0.103, 0.183, 0.126],
        [0.025, 0.176, 0.141],
        [0.22, 0.169, 0.124],
        [0.343, 0.214, 0.155],
        [0.51, 0.324, 0.185, 0, 0.015],
        [0.61, 0.28, 0.157, 0, 0.015],
        [0.718, 0.136, 0.12, 0, 0.057]
      ],
      12
    )
    loft(
      'basalt',
      [
        [0.163, 0.157, 0.13],
        [0.328, 0.219, 0.167],
        [0.516, 0.302, 0.196],
        [0.58, 0.269, 0.169],
        [0.643, 0.215, 0.154]
      ],
      12
    )
    for (const s of signs) {
      for (let k = 0; k < 4; k++) {
        const z = 0.16 + k * 0.083
        const w = 0.173 + k * 0.028
        point(
          k === 3 ? 'gold' : 'bronze',
          [s * w, 0.077, z + 0.13],
          [s * 0.018, 0.177, z],
          0.042,
          0.01,
          0.61,
          0.02
        )
        point('stone', [s * w, 0.046, z + 0.158], [s * 0.012, 0.187, z + 0.024], 0.061, 0.019, 0.75, 0.02)
        point('horn', [s * w, -0.077, z + 0.147], [s * 0.011, -0.18, z], 0.042, 0.009, 0.6, 0.02)
      }
      point('muscle', [s * 0.268, 0.06, 0.558], [s * 0.019, 0.177, 0.495], 0.098, 0.046, 0.71, 0.021)
      point('ivory', [s * 0.281, -0.035, 0.601], [s * 0.018, 0.23, 0.431], 0.055, 0.009, 0.69, 0.012)
      point('bronze', [s * 0.24, 0.087, 0.535], [s * 0.009, 0.221, 0.392], 0.024, 0.009, 0.7, 0.012)
      for (let k = 0; k < 4; k++) {
        const z = 0.614 - k * 0.082
        point(
          k % 2 ? 'ivory' : 'horn',
          [s * 0.136, -0.09, z],
          [s * (0.226 + 0.032 * k), -0.326, z + 0.212 - 0.064 * k],
          0.06,
          0.002,
          0.74,
          0.03
        )
      }
    }
    band('bronze', 0.624, 0.198, 0.171, 0.059, 0, 0.026)
    gem('bronze', [0, 0.21, 0.45], 0.067, 0.034, 0.124)
    gem('fire', [0, 0.234, 0.45], 0.031, 0.015, 0.079)
  }
  joint('hips', root)
  band('strap', 0.054, boss ? 0.199 : 0.169, boss ? 0.155 : 0.118, 0.102)
  band('gold', 0.094, boss ? 0.202 : 0.175, boss ? 0.158 : 0.12, 0.022)
  band('bronze', 0.018, boss ? 0.204 : 0.174, boss ? 0.157 : 0.128, 0.022)
  gem('gold', [0, boss ? 0.148 : 0.12, 0.046], 0.065, 0.027, 0.073)
  gem(boss ? 'fire' : 'crimson', [0, boss ? 0.17 : 0.142, 0.046], 0.033, 0.013, 0.038)
  for (const s of signs) {
    const x = boss ? 0.188 : 0.145
    for (let k = 0; k < 3; k++) {
      const z = -0.21 + k * 0.08,
        o = x + 0.02 * (2 - k)
      loft(
        boss ? 'stone' : 'lacquer',
        [
          [z, 0.044, 0.075, s * (o + 0.026), -0.032],
          [z + 0.05, 0.047, 0.115, s * o, -0.012],
          [z + 0.125, 0.032, 0.076, s * (o - 0.012), 0]
        ],
        8
      )
      band(k === 2 ? 'gold' : boss ? 'bronze' : 'iron', z + 0.025, 0.047, 0.105, 0.02, s * (o + 0.016), -0.024, 8)
    }
  }
  joint('head', [0, boss ? 0.093 : 0, 1.68])
  if (boss) {
    loft(
      'basalt',
      [
        [-0.032, 0.062, 0.096, 0, 0.067],
        [0.033, 0.105, 0.129, 0, 0.063],
        [0.166, 0.146, 0.147, 0, 0.034],
        [0.249, 0.133, 0.124, 0, 0.018],
        [0.28, 0.083, 0.087]
      ],
      10
    )
    loft(
      'horn',
      [
        [0.004, 0.039, 0.027, 0, 0.172],
        [0.057, 0.078, 0.048, 0, 0.178],
        [0.101, 0.083, 0.054, 0, 0.17],
        [0.135, 0.038, 0.036, 0, 0.168]
      ],
      8
    )
    for (const s of signs) {
      loft(
        'stone',
        [
          [0.018, 0.025, 0.033, s * 0.062, 0.148],
          [0.12, 0.047, 0.047, s * 0.081, 0.142],
          [0.174, 0.05, 0.047, s * 0.087, 0.107],
          [0.25, 0.024, 0.029, s * 0.072, 0.057]
        ],
        7
      )
      point('fire', [s * 0.083, 0.178, 0.141], [s * 0.012, 0.212, 0.119], 0.019, 0.008, 0.71)
      point('bronze', [s * 0.113, 0.159, 0.184], [s * 0.012, 0.226, 0.136], 0.031, 0.018, 0.66, -0.006)
      point('ivory', [s * 0.051, 0.193, 0.032], [s * 0.069, 0.226, 0.125], 0.024, 0.002, 0.74)
      // Tall folded horns and shorter rear hooks.
      loft(
        'horn',
        [
          [0.162, 0.061, 0.079, s * 0.101, -0.012],
          [0.237, 0.067, 0.063, s * 0.15, -0.027],
          [0.284, 0.052, 0.053, s * 0.193, -0.055],
          [0.348, 0.041, 0.041, s * 0.218, -0.079],
          [0.425, 0.022, 0.028, s * 0.216, -0.061],
          [0.524, 0.002, 0.002, s * 0.189, 0.012]
        ],
        8
      )
      band('gold', 0.273, 0.06, 0.06, 0.021, s * 0.185, -0.047, 8)
      point('ivory', [s * 0.119, -0.012, 0.156], [s * 0.302, -0.159, 0.306], 0.047, 0.002, 0.81, 0.027)
    }
    gem('bronze', [0, 0.175, 0.219], 0.049, 0.049, 0.139)
    gem('fire', [0, 0.219, 0.214], 0.017, 0.011, 0.05)
    // An asymmetric fan of long hackles falls across the back.
    for (let k = 0; k < 19; k++) {
      const t = (k - 9) / 9,
        x = t * 0.313,
        h = 0.31 - 0.15 * Math.abs(t)
      const z = -0.49 + 0.28 * Math.abs(t) + 0.075 * Math.sin(k * 13.64)
      loft(
        ['ash', 'ivory', 'horn', 'ash', 'horn'][k % 5],
        [
          [z, 0.002, 0.002, x * 1.37, -0.495 + 0.06 * Math.sin(k * 17)],
          [z * 0.56, 0.038, 0.029, x * 1.19, -0.407 + 0.049 * Math.sin(k * 5)],
          [0.037, 0.059, 0.055, x * 0.89, -0.248 + 0.048 * Math.cos(k * 3)],
          [h - 0.039, 0.04, 0.06, x * 0.49, -0.091],
          [h + 0.051, 0.002, 0.002, x * 0.672, -0.142]
        ],
        6
      )
    }
  } else {
    loft(
      'silk',
      [
        [-0.01, 0.062, 0.064],
        [0.04, 0.071, 0.079, 0, 0.017],
        [0.108, 0.102, 0.114, 0, 0.013],
        [0.207, 0.096, 0.091],
        [0.248, 0.056, 0.062]
      ],
      12
    )
    loft(
      'iron',
      [
        [0.02, 0.022, 0.024, 0, 0.08],
        [0.081, 0.084, 0.063, 0, 0.063],
        [0.122, 0.088, 0.056, 0, 0.067]
      ],
      8
    )
    band('lacquer', 0.114, 0.108, 0.132, 0.034, 0, 0.006, 10)
    for (const s of signs) {
      point('ice', [s * 0.074, 0.11, 0.137], [s * 0.014, 0.145, 0.121], 0.009, 0.003, 0.69)
      point('gold', [s * 0.093, 0.07, 0.115], [0, 0.141, 0.072], 0.008, 0.003)
      point('steel', [s * 0.1, 0.031, 0.124], [s * 0.166, -0.108, 0.235], 0.022, 0.002, 0.4, 0.021)
    }
    loft(
      'shade',
      [
        [0.09, 0.074, 0.078, 0, -0.062],
        [0.174, 0.116, 0.124, 0, -0.002],
        [0.237, 0.099, 0.122, 0, -0.029],
        [0.283, 0.04, 0.067, 0, -0.073]
      ],
      12
    )
    for (let k = 0; k < 15; k++) {
      const t = (k - 7) / 7,
        x = t * 0.111,
        z = 0.204 - 0.047 * Math.abs(t)
      point(
        k % 4 === 0 ? 'shade' : 'hair',
        [x * 0.82, 0.087 - 0.058 * Math.abs(t), z],
        [x * 1.32, -0.243 + 0.06 * Math.sin(k * 14), z + 0.12 + 0.06 * Math.sin(k * 4)],
        0.037,
        0.002,
        0.76,
        -0.054,
        6
      )
    }
    for (const s of signs) {
      point('hair', [s * 0.086, 0.033, 0.21], [s * 0.105, 0.12, 0.062], 0.03, 0.002, 0.62, 0.021)
    }
    band('gold', 0.277, 0.051, 0.052, 0.05, 0, -0.109, 8)
    point('hair', [0, -0.102, 0.284], [0.016, -0.375, 0.317], 0.058, 0.005, 0.7, -0.062, 8)
  }
  const ox = boss ? 0.326 : 0.229,
    oz = boss ? 0.544 : 0.551
  const upper = boss ? 0.362 : 0.329,
    lower = boss ? 0.365 : 0.324
  for (const s of signs) {
    const side = s === 1 ? 'R' : 'L'
    const m = boss ? 1.36 : 1,
      x = ox * s,
      z = oz + 1
    joint('arm' + side, [x, 0, z])
    loft(
      boss ? 'muscle' : 'silk',
      [
        [-upper - 0.042, 0.049 * m, 0.047 * m],
        [-upper + 0.058, 0.065 * m, 0.067 * m],
        [-0.171, 0.077 * m, 0.072 * m],
        [-0.064, 0.086 * m, 0.09 * m],
        [0.03, 0.074 * m, 0.072 * m],
        [0.071, 0.039 * m, 0.041 * m]
      ],
      10
    )
    for (let k = 0; k < 3; k++) {
      const y = -0.204 + k * 0.065,
        w = (0.097 + k * 0.013) * m,
        d = w * 1.13
      loft(
        boss ? 'stone' : 'lacquer',
        [
          [y, 0.051 * m, 0.069 * m, s * 0.04],
          [y + 0.044, w, d, s * 0.024],
          [y + 0.112, w * 0.74, d * 0.71, s * 0.009]
        ],
        8
      )
      band(k === 2 ? 'gold' : boss ? 'bronze' : 'iron', y + 0.04, w * 1.022, d * 1.025, 0.018, s * 0.026, 0, 8)
    }
    loft(
      boss ? 'bronze' : 'iron',
      [
        [-0.052, 0.117 * m, 0.122 * m, s * 0.028],
        [0.008, 0.136 * m, 0.13 * m, s * 0.028],
        [0.077, 0.079 * m, 0.111 * m, s * 0.009],
        [0.102, 0.036 * m, 0.046 * m, s * 0.021]
      ],
      8
    )
    if (boss) {
      for (let k = 0; k < 4; k++) {
        const h = 0.302 - 0.046 * k
        point(
          k % 2 ? 'horn' : 'ivory',
          [s * (0.02 + k * 0.032), 0.019 - k * 0.027, 0.053 - 0.035 * k],
          [s * (0.121 + k * 0.077), -0.056 - 0.062 * k, h - 0.071 * k],
          0.063,
          0.003,
          0.82,
          0.027
        )
      }
      gem('fire', [s * 0.119, 0.132, 0.002], 0.027, 0.021, 0.052)
    } else {
      point('steel', [s * 0.098, -0.026, 0.051], [s * 0.17, -0.147, 0.068], 0.032, 0.003, 0.52, 0.013)
      band('gold', -0.228, 0.072, 0.071, 0.025)
    }
    joint('fore' + side, [x, 0, z - upper])
    loft(
      boss ? 'hide' : 'silk',
      [
        [-lower - 0.012, 0.045 * m, 0.044 * m],
        [-0.212, 0.061 * m, 0.054 * m],
        [-0.074, 0.071 * m, 0.084 * m],
        [0.023, 0.048 * m, 0.054 * m]
      ],
      10
    )
    loft(
      boss ? 'basalt' : 'iron',
      [
        [-lower + 0.041, 0.058 * m, 0.054 * m],
        [-0.169, 0.076 * m, 0.071 * m],
        [-0.084, 0.089 * m, 0.087 * m],
        [0.028, 0.039 * m, 0.05 * m]
      ],
      8
    )
    for (let k = 0; k < 3; k++) {
      const w = (0.059 + k * 0.016) * m
      band(
        k === 1 ? (boss ? 'bronze' : 'lacquer') : 'gold',
        -lower + 0.046 + k * 0.094,
        w,
        w * 0.968,
        0.033,
        0,
        0,
        8
      )
    }
    point(
      boss ? 'ivory' : 'steel',
      [s * 0.068 * m, 0.009, -0.196],
      [s * 0.14 * m, -0.051, 0.071],
      0.038 * m,
      0.003,
      0.61,
      0.027
    )
    joint('hand' + side, [x, 0, z - upper - lower])
    loft(
      boss ? 'stone' : 'lacquer',
      [
        [-0.122, 0.043 * m, 0.038 * m],
        [-0.091, 0.056 * m, 0.066 * m],
        [-0.035, 0.049 * m, 0.064 * m],
        [0.014, 0.039 * m, 0.049 * m]
      ],
      8
    )
    for (let k = 0; k < 4; k++) {
      const y = (k - 1.5) * 0.029 * m
      point(
        boss ? 'horn' : 'iron',
        [s * 0.031 * m, y, -0.066],
        [s * 0.011, y + 0.002, -0.145],
        0.017 * m,
        0.011 * m
      )
      if (boss && s === -1)
        point(
          'ivory',
          [s * 0.012, y, -0.132],
          [-0.005, 0.064 + y, -0.244 - 0.018 * Math.cos(k)],
          0.016,
          0.002,
          0.82,
          0.022
        )
    }
    point(boss ? 'bronze' : 'steel', [s * -0.034 * m, 0.04, -0.012], [s * -0.026, 0.062, -0.087], 0.024 * m, 0.012)
    const hip = (boss ? 0.13 : 0.103) * s
    joint('thigh' + side, [hip, 0, 1])
    loft(
      boss ? 'hide' : 'silk',
      [
        [-0.49, 0.058 * m, 0.06 * m],
        [-0.353, 0.073 * m, 0.081 * m],
        [-0.18, 0.102 * m, 0.107 * m],
        [-0.056, 0.096 * m, 0.091 * m],
        [0.048, 0.076 * m, 0.081 * m]
      ],
      10
    )
    band('strap', -0.269, 0.096 * m, 0.104 * m, 0.063)
    band('bronze', -0.264, 0.098 * m, 0.108 * m, 0.018)
    point(
      boss ? 'stone' : 'iron',
      [s * 0.072 * m, 0.057, -0.18],
      [s * 0.072 * m, 0.046, -0.358],
      0.043 * m,
      0.008,
      0.7,
      0.015
    )
    joint('shin' + side, [hip, 0, 0.545])
    loft(
      boss ? 'basalt' : 'lacquer',
      [
        [-0.476, 0.049 * m, 0.046 * m],
        [-0.382, 0.058 * m, 0.059 * m],
        [-0.235, 0.073 * m, 0.094 * m, 0, -0.019],
        [-0.126, 0.08 * m, 0.092 * m, 0, -0.012],
        [0.018, 0.063 * m, 0.068 * m]
      ],
      10
    )
    for (let k = 0; k < 3; k++) {
      const w = (0.061 + k * 0.011) * m
      band(k === 2 ? 'gold' : boss ? 'bronze' : 'iron', -0.371 + k * 0.119, w, w * 1.14, 0.025, 0, -0.01, 10)
    }
    loft(
      boss ? 'bronze' : 'iron',
      [
        [-0.364, 0.034 * m, 0.028 * m, 0, 0.049],
        [-0.15, 0.061 * m, 0.038 * m, 0, 0.062],
        [-0.024, 0.079 * m, 0.052 * m, 0, 0.061],
        [0.078, 0.013 * m, 0.012 * m, 0, 0.086]
      ],
      7
    )
    gem(boss ? 'ivory' : 'steel', [0, 0.114 * m, -0.004], 0.041 * m, 0.023 * m, 0.099)
    point(boss ? 'horn' : 'steel', [0, 0.094 * m, -0.047], [0, 0.073 * m, -0.346], 0.018, 0.003, 0.54)
    joint('foot' + side, [hip, 0, 0.09])
    loft(
      boss ? 'strap' : 'silk',
      [
        [-0.088, 0.071 * m, 0.14 * m, 0, 0.069],
        [-0.051, 0.079 * m, 0.148 * m, 0, 0.063],
        [0.008, 0.068 * m, 0.094 * m, 0, 0.022],
        [0.05, 0.044 * m, 0.056 * m]
      ],
      10
    )
    band(boss ? 'bronze' : 'iron', -0.072, 0.079 * m, 0.148 * m, 0.023, 0, 0.066, 10)
    if (boss) {
      for (let k = -1; k <= 1; k++)
        point(
          'ivory',
          [k * 0.056, 0.158, -0.032],
          [k * 0.071, 0.32 - 0.015 * Math.abs(k), -0.078],
          0.031,
          0.004,
          1,
          -0.008
        )
    } else {
      point('steel', [0, 0.143, -0.022], [0, 0.235, -0.044], 0.037, 0.009, 0.61)
    }
  }
  // Grip origin. The weapon points along +Z in Sculta, +Y in glTF.
  joint('weapon', [boss ? 0.94 : 0.68, 0.021, 0.55])
  const tip = boss ? 1.84 : 2.08
  band('strap', -0.076, 0.031, 0.031, 0.638)
  for (let j = 0; j < 11; j++) band(j % 2 ? 'bronze' : 'lacquer', -0.324 + j * 0.047, 0.034, 0.034, 0.015, 0, 0, 8)
  band('gold', -0.39, 0.046, 0.041, 0.083)
  gem(boss ? 'fire' : 'ice', [0, 0, -0.439], 0.035, 0.032, 0.068)
  band('gold', 0.168, 0.051, 0.048, 0.066)
  band(boss ? 'bronze' : 'iron', 0.206, boss ? 0.206 : 0.119, boss ? 0.081 : 0.093, 0.039, 0, 0, 10)
  band('gold', 0.217, boss ? 0.2 : 0.118, boss ? 0.082 : 0.095, 0.012, 0, 0, 10)
  if (boss) {
    loft(
      'stone',
      [
        [0.208, 0.092, 0.037],
        [0.34, 0.174, 0.057],
        [0.662, 0.112, 0.043],
        [1.418, 0.174, 0.044, 0.013],
        [1.592, 0.199, 0.035, 0.006],
        [tip, 0.016, 0.005, 0.137]
      ],
      6
    )
    for (const s of signs) {
      loft(
        'gold',
        [
          [0.22, 0.041, 0.023, s * 0.068],
          [0.352, 0.029, 0.039, s * 0.16],
          [0.662, 0.014, 0.021, s * 0.107],
          [1.429, 0.022, 0.024, s * 0.167 + 0.014],
          [1.593, 0.026, 0.018, s * 0.19 + 0.009],
          [tip, 0.002, 0.002, 0.14]
        ],
        6
      )
      point('horn', [s * 0.091, 0, 0.204], [s * 0.29, 0, 0.419], 0.053, 0.003, 0.5, 0.033)
      point('fire', [0, 0.059 * s, 0.335], [0.049, 0.036 * s, 1.624], 0.014, 0.005, 0.76)
    }
    gem('bronze', [0, 0.059, 0.492], 0.089, 0.031, 0.219)
    gem('fire', [0, 0.082, 0.48], 0.034, 0.019, 0.124)
  } else {
    loft(
      'steel',
      [
        [0.208, 0.041, 0.013],
        [0.377, 0.046, 0.013],
        [1.255, 0.038, 0.011, 0.013],
        [1.915, 0.033, 0.009, 0.061],
        [tip, 0.002, 0.001, 0.136]
      ],
      6
    )
    loft(
      'edge',
      [
        [0.22, 0.009, 0.011, -0.039],
        [0.402, 0.011, 0.01, -0.037],
        [1.25, 0.009, 0.009, -0.022],
        [1.91, 0.007, 0.006, 0.031],
        [tip, 0.001, 0.001, 0.134]
      ],
      6
    )
    loft(
      'gold',
      [
        [0.224, 0.014, 0.015, 0.033],
        [0.396, 0.009, 0.013, 0.04],
        [1.255, 0.007, 0.01, 0.045],
        [1.91, 0.007, 0.009, 0.093],
        [tip, 0.001, 0.001, 0.136]
      ],
      6
    )
    for (const s of signs) {
      point('lacquer', [0, s * 0.013, 0.322], [0.066, s * 0.008, 1.91], 0.012, 0.004, 0.52, 0.002)
      gem('ice', [0, s * 0.016, 0.349], 0.016, 0.009, 0.11)
    }
  }
  if (process.argv.includes('--generate')) writeFileSync(file, lines.join('\n') + '\n')
  const obj = '.checks/' + id
  const model = 'art/sculta/' + id + '.glb'
  if (process.argv.includes('--pack')) {
    rigs.push({ id, glb: readFileSync(model), origins, palette, upper, lower })
    continue
  }
  const cmd = spawnSync(
    'sculta',
    [
      'eval',
      '--strict',
      '--scene',
      '--out',
      model,
      '--render',
      obj + '.png',
      '--size',
      '950',
      '--view',
      'quad',
      file
    ],
    { encoding: 'utf8' }
  )
  if (cmd.error) throw cmd.error
  if (cmd.status !== 0) throw Error(cmd.stderr.slice(-2000) + cmd.stdout.slice(-900))
  const log = cmd.stderr + cmd.stdout
  writeFileSync(obj + '.log', log)
  const verified = log.match(/WT=ok NM=0/g)?.length
  const expected = readFileSync(file, 'utf8').match(/^\w+_\w+_\d+ = /gm)?.length
  if (!verified || verified !== expected)
    throw Error('Unexpected mesh report for ' + id + ': ' + verified + ' vs ' + expected)
  console.log(id, verified, 'closed manifold parts')
  rigs.push({ id, glb: readFileSync(model), origins, palette, upper, lower })
}
pack(rigs)
