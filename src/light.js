import * as T from 'three'
import { V, attackOrigin, gate, EYE, decay, smooth, rng } from './timeline.js'

export const U = (value) => ({ value })
export const SUN = V(1, 0.32, 0.071)
export const ICE = V(0.44, 0.32, 1)
export const RED = V(1, 0.111, 0.023)

export const common = `
uniform float now;
uniform float storm;
uniform sampler2D noiseMap;
uniform vec3 lampPos[5];
uniform vec3 lampColor[5];
float sat(float x) { return clamp(x,0.,1.); }
float n2(vec2 uv) { return texture2D(noiseMap,uv).r; }
float hash21(vec2 p) {
  vec3 v = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  v += dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
`

// Seamless octave noise. R is smoke, G is coarse stone, B is grain, A is turbulence.
function makeNoise() {
  const size = 256,
    rnd = rng(5802)
  const seed = Float32Array.from({ length: size * size }, rnd)
  const rgba = new Uint8Array(size * size * 4)
  function sample(x, y, k) {
    const s = size / k,
      i = Math.floor(x / s),
      j = Math.floor(y / s)
    const u = smooth(0, 1, x / s - i),
      v = smooth(0, 1, y / s - j)
    const a = (i + 1) % k,
      b = (j + 1) % k
    return (
      (1 - v) * ((1 - u) * seed[i + j * size] + u * seed[a + j * size]) +
      v * ((1 - u) * seed[i + b * size] + u * seed[a + b * size])
    )
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      let f = 0,
        g = 0,
        amp = 0.435
      for (let k = 4; k <= 256; k *= 2) {
        const n = sample(x, y, k)
        f += amp * n
        g += Math.abs(n - 0.5) * 2 * amp
        amp *= 0.576
      }
      rgba[i * 4] = f * 250
      rgba[i * 4 + 1] = sample(x, y, 16) * 255
      rgba[i * 4 + 2] = seed[i] * 255
      rgba[i * 4 + 3] = g * 250
    }
  }
  const texture = new T.DataTexture(rgba, size, size)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = texture.needsUpdate = true
  return texture
}

export function lighting() {
  const uniforms = {
    now: U(0),
    storm: U(0),
    noiseMap: U(makeNoise()),
    lampPos: U(Array.from({ length: 5 }, () => V())),
    lampColor: U(Array.from({ length: 5 }, () => V()))
  }
  function lamp(i, pos, color, lum) {
    uniforms.lampPos.value[i].copy(pos)
    uniforms.lampColor.value[i].copy(color).multiplyScalar(lum)
  }
  function update(s) {
    const { t, hero, boss, age, kick, h, wheel, second } = s
    uniforms.now.value = t
    uniforms.storm.value = second ? 1 : 0
    for (const c of uniforms.lampColor.value) c.setScalar(0)
    const focus = h ? attackOrigin(h) : V()
    if (!second) {
      lamp(0, focus, SUN, 1.97 * kick + 0.86 * boss.hurt)
      lamp(1, boss.p.clone().add(V(-0.19, 1.08, 0.12)), SUN, 0.49 * boss.hit + 0.038)
      const charge =
        gate(t, 2.864, 3.17, 3.304, 3.47) + gate(t, 6.46, 6.624, 6.714, 6.86) + gate(t, 7.642, 7.88, 8.16, 8.44)
      lamp(2, hero.p.clone().add(V(-0.12, 1, 0.03)), SUN, charge * 0.83 + hero.weaponLight * 0.3)
      if (wheel) lamp(3, wheel.p, SUN, 1.2)
      if (t >= 8.4) {
        const pulse = decay(age, 3.3)
        lamp(3, V(3.71, 0.81, 0), SUN, 2.6 * pulse + 0.34)
        lamp(4, V(6.56, 1.12, 0), SUN, 2.3 * pulse + 0.49)
      }
    } else {
      const pool = gate(t, 11.13, 11.168, 14.03, 14.622)
      lamp(
        0,
        EYE.clone().setY(0.765),
        ICE,
        pool * (0.59 + 1.43 * smooth(11.851, 13.906, t) + 0.113 * Math.sin(t * 46)) + kick * 2.91
      )
      lamp(1, hero.p.clone().add(V(0.014, 1.31, 0.36)), ICE, 0.28 + hero.energy * 0.29)
      lamp(2, boss.p.clone().add(V(-0.23, 1.42, 0.18)), ICE, pool * 0.84)
      lamp(3, V(3, 0.91, 0.43), RED, gate(t, 13.964, 14.07, 14.461, 15.87) * 1.52)
      lamp(4, V(3.51, 1.13, 0.23), SUN, decay(t - 14.042, 3.27) * 2.6)
    }
  }
  return { uniforms, update }
}
