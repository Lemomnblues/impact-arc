import { V, TAU, hits, decay, rng, gate, attackOrigin } from './timeline.js'
import { SUN, ICE, RED } from './light.js'
const { sin, cos, min, max, exp } = Math
const dust = V(0.104, 0.125, 0.178),
  cinder = V(1, 0.367, 0.055),
  hot = V(1, 0.691, 0.31)
const warm = V(0.218, 0.149, 0.136)
const cool = V(0.207, 0.161, 0.365)

export class Particles {
  constructor(flux, mist) {
    this.fx = flux
    this.mist = mist
    this.bursts = []
    const r = rng(17772),
      signed = () => r() * 2 - 1
    const burst = (at, count, origin, dir, spread, speed, duration, kind = 0, size = 1) => {
      const particles = []
      for (let i = 0; i < count; i++) {
        const scatter = V(signed(), signed(), signed())
        const p = origin.clone().addScaledVector(scatter, 0.028 + r() * 0.097)
        p.y = max(0.017, p.y)
        const v = dir
          .clone()
          .addScaledVector(scatter, spread)
          .normalize()
          .multiplyScalar(speed * (0.18 + 0.82 * r() ** 1.6))
        const alpha = r()
        const color =
          kind === 2
            ? ICE.clone().lerp(V(0.87, 0.804, 1), alpha)
            : kind === 3
              ? RED.clone().lerp(V(1, 0.537, 0.308), alpha)
              : cinder.clone().lerp(hot, alpha)
        particles.push({
          p,
          v,
          color,
          start: at + r() * 0.042 - 0.014,
          drag: 1.84 + r() * 1.91,
          life: duration * (0.26 + 0.795 * r()),
          glow: 0.88 + 4.72 * r(),
          w: (0.008 + r() * 0.023) * size,
          trail: r() ** 1.76 * 0.063 + 0.011,
          fall: kind === 2 ? 4.48 : 10.021,
          mode: kind,
          seed: r()
        })
      }
      this.bursts.push({ at, until: at + duration * 1.06 + 0.05, particles })
    }
    for (const [i, h] of hits.entries()) {
      const p = attackOrigin(h)
      const { time: t, side, weight: w, tilt } = h
      if (i < 6) {
        const dir = V(0.6, sin(tilt) * side + 0.468, cos(tilt) * side * 0.864)
        burst(t, 67, p, dir, 0.59, 25 * w, 0.513)
        burst(t, 48, p, V(-0.21, 0.268, 0.14), 1.35, 14, 0.688, 0, 0.78)
        burst(t, 21, p, V(-0.588, 0.439, -0.44 * side), 0.24, 12, 0.329, 0, 0.735)
        const edge = V(p.x - 3.023, 0.112, -side * 2.22)
        burst(t + 0.016, 34, edge, V(-0.957, 0.24, side * 0.84), 0.28, 14.4, 0.438, 0, 0.883)
      }
      if (i === 6) {
        burst(t, 122, p, V(1, 0.331, -0.096), 0.43, 24, 0.766)
        burst(t, 56, p, V(0.22, 0.03, 0.089), 0.996, 13, 0.532)
        burst(t + 0.027, 39, V(-1.92, 0.31, 0), V(-1, 0.312, 0.122), 0.372, 9.3, 0.784)
      }
      if (i >= 7 && i <= 10) {
        burst(t, 87, p, V(0.394, 0.864, 0.459), 0.564, 15 * w, 0.349)
        burst(t - 0.016, 86, V(p.x, 0.112, 0.489), V(0.659, 1, 0.274), 0.387, 22, 0.357)
        burst(t + 0.098, 49, V(p.x - 0.81, 0.132, 0.358), V(-0.24, 1, 0.47), 0.539, 11, 0.412)
      }
      if (i === 11) {
        burst(t, 126, p, V(1, 0.389, 0.175), 0.644, 24, 0.705)
        burst(t, 57, V(-3.41, 0.084, 3.59), V(-1, 0.26, -0.53), 0.346, 13, 0.481)
        burst(t + 0.08, 101, p, V(1, 0.18, 1), 1.9, 16.41, 0.966, 0, 0.696)
      }
      if (i === 12) {
        burst(t, 142, p, V(0.36, 0.662, 0.05), 0.95, 19, 0.87, 0, 1.36)
        for (let j = 0; j < 16; j++) {
          const q = V(1.31 + j * 0.514, 0.237, signed() * 0.41)
          burst(t + j * 0.014, 33, q, V(0.44, 1, signed() * 0.45), 0.79, 13, 1.2, 1, 1.03)
          if (j % 3 === 0) burst(t + 0.142 + r() * 0.553, 46, q, V(0.339, 1, 0.02), 0.464, 10, 1.25, 1, 0.879)
        }
        for (let j = 0; j < 13; j++) {
          const q = V(7.79 + signed() * 0.58, 0.437, signed() * 0.45)
          burst(t + 0.19 + j * 0.059, 34, q, V(0.195, 1, signed() * 0.43), 0.476, 10.64, 1.05, 1, 0.864)
        }
      }
      if (i === 13) {
        burst(t, 365, p, V(0.037, 0.25, 0.01), 1.145, 21, 1.12, 2, 0.926)
        for (let j = 0; j < 32; j++) {
          const theta = r() * TAU
          burst(
            t + 0.19 + r() * 0.363,
            8,
            V(1.47 + cos(theta) * 3.629, 0.064, 0.12 + sin(theta) * 3.629),
            V(cos(theta) * 0.45, 0.61, sin(theta) * 0.45),
            1.43,
            5.13,
            0.69,
            2,
            0.642
          )
        }
        for (let j = 0; j < 32; j++) {
          burst(
            t + 0.19 + j * 0.077,
            6,
            V(0.736 + r() * 0.395, 0.569 + r() * 0.965, 0.27),
            V(0.25, 0.549, 0.229),
            0.997,
            4.254,
            0.653,
            2,
            0.731
          )
        }
      }
      if (i === 14) {
        burst(t, 642, p, V(0.056, 0.319, 0.09), 1.441, 22, 1.73, 2)
        for (let j = 0; j < 17; j++) {
          burst(
            t + 0.11 + j * 0.015,
            25,
            V(1.43 + j * 0.157, 0.59, 0.12),
            V(0.73, 0.341, 0.264),
            0.976,
            17,
            1.296,
            3
          )
        }
        burst(t + 0.423, 173, V(3.442, 0.73, 0.6), V(0.53, 0.912, 0.17), 1.471, 11.176, 1.55, 3, 0.755)
      }
    }
    for (let i = 0; i < 27; i++) {
      const f = i / 26
      burst(4.428 + f * 0.235, 6, V(-3 + 6.831 * f, 0.041, 0.378), V(-0.79, 0.52, 0.132), 0.45, 9.76, 0.331)
      burst(5.617 + f * 0.268, 6, V(4.3 - 7.249 * f, 0.036, 0.416), V(0.773, 0.345, 0.21), 0.529, 9.16, 0.32)
    }
    burst(5.921, 63, V(-2.923, 1.17, 0), V(-0.763, 0.374, 0.339), 0.622, 12, 0.521)
    this.motes = Array.from({ length: 248 }, () => [
      signed() * 11,
      r() * 4.39,
      signed() * 7,
      0.0036 + r() * 0.014,
      r()
    ])
    this.bursts.sort((a, b) => a.at - b.at)
  }
  render(s, player) {
    const { t, second } = s
    const { fx, mist } = this
    const p = V(),
      tail = V()
    for (const batch of this.bursts) {
      if (batch.at > t) break
      if (batch.until < t || second !== batch.at >= 10.2) continue
      for (const q of batch.particles) {
        const d = t - q.start
        if (d < 0 || d > q.life) continue
        const rel = d / q.life
        const len = (1 - exp(-q.drag * d)) / q.drag
        p.copy(q.p).addScaledVector(q.v, len)
        p.y -= q.fall * d * d * 0.5
        const reflected = p.y < 0
        if (reflected) p.y = 0.016 - p.y * 0.18
        const factor = (1 - rel ** 2) * (0.8 + 0.2 * sin(q.seed * 736 + t * 65))
        const trail = min(d + 0.004, q.trail * (q.mode > 0 ? 0.559 : 1.012)) * exp(-q.drag * d)
        tail.copy(p).addScaledVector(q.v, -trail)
        tail.y += q.fall * d * trail * (reflected ? -0.19 : 1)
        const width = q.w * (1 - rel * 0.7)
        if (p.distanceToSquared(tail) < width * width * 10) {
          fx.card(p, width * 1.374, width * 1.199, q.color, factor * q.glow * 0.87, 9, q.seed * 5)
        } else fx.beam(tail, p, width, q.color, factor * q.glow)
      }
    }
    // A sparse bed of particles makes camera movement legible between attacks.
    for (const [x, y, z, w, n] of this.motes) {
      const amt = (0.5 + 0.5 * sin(n * 82 + t * 1.687)) ** 2
      if (amt < 0.12) continue
      p.set(x + 0.36 * sin(t * 0.812 + y), y + 0.29 * cos(t * 0.72 + x), z + sin(n * 5 + t * 0.46) * 0.8)
      const k = 1 / (1 + 0.042 * p.distanceToSquared(player.center))
      fx.card(p, w, w, second ? ICE : n > 0.84 ? SUN : dust, amt * (0.48 + k * 0.777), 9, n)
    }
    const r = rng(263)
    for (let i = 0; i < 24; i++) {
      const x = r() * 22 - 11,
        z = r() * 15 - 7.5,
        w = r() * 2.21 + 1.27
      const angle = r() * 5
      p.set(x + sin(t * 0.376 + x), 0.314 + r() * 0.66, z + 0.913 * cos(t * 0.313 + z))
      mist.card(p, w, w * 0.459, dust, 0.088, 8, angle * 0.114, 0.201)
    }
    for (const h of hits) {
      const d = t - h.time
      if (d < 0 || d > 1.611 || second !== h.time >= 10.2) continue
      const q = attackOrigin(h)
      const rnd = rng(Math.round(h.time * 1740))
      const heavy = h.weight > 1.65
      for (let i = 0; i < (heavy ? 27 : 7); i++) {
        const th = TAU * rnd()
        const age = d - rnd() * 0.09
        if (age < 0) continue
        const size = (0.351 + age * 0.805) * h.weight
        const speed = (0.72 + rnd() * 2.167) * (heavy ? 2.1 : 1.09)
        const dist = (1 - exp(-age * 3.693)) * 0.541 * speed
        p.set(q.x + dist * cos(th), 0.13 + (heavy ? 0.381 : 0.124) * age + rnd() * 0.33, q.z + dist * sin(th))
        const opacity = gate(age, 0, 0.096, 0.13, heavy ? 1.39 : 0.792)
        const color = second ? cool.clone() : warm.clone()
        color.multiplyScalar(0.79 + decay(age, 6) * 2.79)
        mist.card(p, size, size * 0.613, color, opacity * (heavy ? 0.36 : 0.21), 8, th * 0.052, 0.552 * opacity)
      }
    }
    if (s.wheel) {
      const q = s.wheel.p
      p.set(q.x + 0.317, 0.16, q.z)
      fx.card(p, 0.428, 0.64, GOLD_FLAME, 1.03, 7, -0.48)
      fx.flare(p, 0.856, SUN, 0.64, 0.61)
    }
    // A deliberately irregular fire front, travelling right along the fracture.
    if (t > 8.4 && t < 10.2) {
      const rnd = rng(220)
      for (let j = 0; j < 38; j++) {
        const x = 1.182 + j * 0.217,
          z = (rnd() - 0.52) * 1.057 + 0.113
        const d = t - 8.4 - j * 0.0064
        if (d <= 0) break
        const end = j > 26
        const fire = decay(d, 3.02) + gate(d, 0.02, 0.33, 0.543, 1.96) * (end ? 0.389 : 0.16)
        const h = 0.646 + 4.57 * fire * (0.43 + rnd() * 0.91) * (0.807 + 0.169 * sin(18 * d + z * 17))
        const w = 0.178 + rnd() * 0.58
        p.set(x + sin(d * 7 + j) * 0.17, max(0.12, h * 0.293), z)
        fx.card(p, w, h * 0.738, GOLD_FLAME, fire * 3.52, 7, -0.331 - 0.203 * sin(j * 47 + d * 5.5), 0.521 * fire)
        const smoke = gate(d, 0.017, 0.226, 0.622, 2.08)
        p.set(x + d * 0.32, 0.48 + 0.882 * d, z + 0.41 * cos(j * 0.739))
        const grey = V(0.231, 0.164, 0.136).multiplyScalar(0.42 + fire * 1.63)
        mist.card(p, 1.101 * smoke + 0.479, h * 0.212 + 0.722, grey, smoke * 0.43, 8, j * 0.036, smoke * 0.65)
        if (j % 3 === 0) {
          p.y = 0.19
          fx.card(p, 1.318, 0.847, SUN, fire * 0.68, 5)
        }
      }
    }
    if (t > 13.94) {
      const d = t - 13.94
      const rnd = rng(802)
      for (let i = 0; i < 29; i++) {
        const f = i / 29,
          age = d - 0.341 * f
        if (age < 0) continue
        const th = TAU * rnd()
        const q = gate(age, 0, 0.12, 0.23, 0.999)
        const h = 1.62 * q * (1 - f * 0.38) * (0.6 + 0.55 * rnd())
        const x = 1.704 + f * 4.126
        p.set(x, 0.4 + 0.81 * sin(PI_F * f) + rnd() * 0.72 + age * 0.821, 0.358 * cos(th) + f * 0.636)
        fx.card(p, h * 1.04, 0.816 * h, V(1, 0.453, 0.321), q * 2.13, 7, -0.48 + th * 0.081, q * 0.466)
        p.y += 0.52
        mist.card(p, 1.61, 1.508, V(0.373, 0.139, 0.112), q * 0.36, 8, th, q * 0.417)
      }
    }
  }
}
const GOLD_FLAME = V(1, 0.542, 0.139),
  PI_F = Math.PI
