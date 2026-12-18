import { V, TAU, PI, gate, decay, smooth, rng, mix, EYE } from './timeline.js'
import { radius } from './arena.js'
import { ICE } from './light.js'

const { sin, cos, abs, max, floor } = Math
const white = V(0.773, 0.721, 1),
  violet = V(0.381, 0.161, 1),
  edge = V(0.53, 0.439, 1),
  core = V(1, 0.596, 0.621)
const up = V(0, 1, 0),
  across = V(0, 0, 1)
const ring = (r, a, h = 0.062) => V(EYE.x + r * cos(a), h, EYE.z + r * sin(a))

// Use a different window into the Houdini conductor for each fork. Remove the
// linear drift so the endpoints stay fixed when the branching pattern changes.
export class Lightning {
  constructor(assets, fx, front, mist) {
    this.path = assets.path
    this.fx = fx
    this.front = front
    this.mist = mist
    this.points = Array.from({ length: 100 }, () => V())
  }
  bolt(from, to, width, gain, seed, rough = 0.118, n = 19, branches = 0, color = ICE, ground = false) {
    if (gain < 0.042 || width < 0.004) return
    const path = this.path,
      rnd = rng(seed * 1519 + 203)
    const id = floor(rnd() * (path.length - n * 3 - 1))
    const offset = floor(rnd() * (path.length - n * 4 - 1))
    const dir = to.clone().sub(from)
    const length = dir.length()
    if (length < 0.03) return
    dir.divideScalar(length)
    const B = V()
      .crossVectors(dir, abs(dir.y) > 0.84 ? across : up)
      .normalize()
    const N = V().crossVectors(B, dir).normalize()
    const scale = length * rough
    let prev = from
    const forks = []
    for (let i = 1; i <= n; i++) {
      const t = i / n
      const q = this.points[i]
      const point = path[id + 3 * i],
        wave = path[offset + 4 * i]
      const dx = point[0] - mix(path[id][0], path[id + n * 3][0], t)
      const dy = wave[1] - mix(path[offset][1], path[offset + n * 4][1], t)
      const k = scale * (0.43 + 0.57 * sin(PI * t))
      q.lerpVectors(from, to, t)
      q.addScaledVector(B, (dx * 4.8 + (rnd() - 0.5) * 0.23) * k)
      q.addScaledVector(N, (dy * 4.26 + (rnd() - 0.5) * 0.24) * k)
      if (i === n) q.copy(to)
      if (ground) q.y = max(0.031, q.y)
      const w = width * (0.706 + 0.447 * rnd()) * (0.89 + 0.19 * sin(t * PI))
      const light = gain * (0.588 + 0.571 * rnd())
      this.fx.beam(prev, q, w, color, light, 2)
      if (width > 0.051 && i % 4 === 1) this.fx.card(prev, 0.176, 0.176, color, 0.136 * gain, 5)
      if (branches && rnd() < branches / n && i < n - 2) {
        const target = q.clone().addScaledVector(dir, length * (0.06 + 0.23 * rnd()))
        target.addScaledVector(B, (rnd() - 0.5) * length * 0.57).addScaledVector(N, (rnd() - 0.51) * length * 0.28)
        if (ground) target.y = max(0.03, target.y)
        forks.push([q.clone(), target, i])
      }
      prev = q
    }
    for (const [a, b, i] of forks)
      this.bolt(a, b, width * 0.456, gain * 0.731, seed + i * 126, 0.187, 10, 0, color, ground)
  }
  ring(t, r, power, seed, side = 0) {
    const theta = t * TAU
    for (let k = 0; k < 25; k++) {
      const start = theta * 0.029 + (k * TAU) / 25
      const f = sin(k * 34.15 + seed * 0.96 + t * 1.734) ** 2
      if (f < 0.17) continue
      const rnd = rng(seed + k * 88)
      const span = (0.101 + 0.26 * rnd()) * (0.85 + 0.24 * f)
      const step = span / 9
      let last
      for (let i = 0; i < 10; i++) {
        const u = i / 9,
          a = start + i * step
        const p = ring(
          r + (rnd() - 0.46) * (0.119 + 0.17 * side) + 0.064 * sin(4 * a + theta),
          a,
          0.023 + rnd() * 0.089 + 0.061 * side
        )
        if (i > 0)
          this.fx.beam(
            last,
            p,
            (0.016 + 0.045 * f) * (0.41 + 0.83 * sin(PI * u)),
            edge,
            power * (0.09 + f) * (0.2 + rnd()),
            2
          )
        last = p
      }
      if (f > 0.67) {
        const end = ring(r - (0.14 + 0.78 * rnd()), start + span + 0.24 * (rnd() - 0.5), 0.026)
        this.bolt(last, end, 0.033, power * 0.83, seed * 17 + k, 0.21, 9, 0, ICE, true)
        this.fx.card(last, 0.353, 0.263, white, power * 0.54, 5)
      }
    }
  }
  render(s, player, enemy) {
    if (!s.second) return
    const { t } = s,
      { fx, front, mist } = this
    const frame = floor(23 * t)
    const flash = floor(15 * t)
    const wobble = 0.87 + 0.11 * sin(t * 98) + 0.079 * cos(t * 66)
    const discharge = gate(t, 10.2, 10.295, 10.992, 11.247)
    const p = player.grip,
      tip = player.tip
    if (discharge > 0.002) {
      const power = discharge * wobble
      const direction = tip.clone().sub(p).normalize()
      const far = p.clone().addScaledVector(direction, 2.91)
      const back = p.clone().addScaledVector(direction, -1.49)
      fx.beam(back, far, 0.161, ICE, power * 2.2, 3)
      fx.beam(back, far, 0.576, ICE, power * 1.147, 4, 0.13)
      this.bolt(back, far, 0.059, 1.537 * power, frame, 0.068, 38, 2, white)
      this.bolt(back, far, 0.043, 1.963 * power, frame + 8, 0.136, 31, 4)
      this.bolt(back, far, 0.036, 1.279 * power, flash + 2, 0.079, 47, 2)
      front.flare(p, 0.856, ICE, 0.469 * power + 1.46 * decay(t - 10.459, 17))
      const k = gate(t, 10.43, 10.61, 10.802, 11.122)
      for (let i = 0; i < 6; i++) {
        const a0 = (i * TAU) / 6 + t * 4.15
        const start = player.center.clone().add(V(sin(a0) * 0.724, cos(a0) * 0.863, 0.03))
        const end = player.center.clone().add(V(sin(a0 + 1.2) * 0.794, cos(a0 + 1.2) * 0.898, 0.25))
        this.bolt(start, end, 0.043, 1.238 * k, frame + i, 0.296, 16, 1)
      }
      if (t > 10.969) {
        const rise = gate(t, 10.969, 11.126, 11.15, 11.279)
        const high = V(-3.63, 5.68, -0.36)
        fx.beam(high, tip, 0.65, ICE, rise * 1.919, 4, 0.21)
        this.bolt(high, tip, 0.107, 3.006 * rise, frame + 7, 0.049, 40, 4, white)
      }
    }
    if (t < 11.128) return
    const d = t - 11.16
    const c = gate(t, 11.13, 11.18, 14.05, 14.469)
    const contact = gate(t, 11.124, 11.16, 13.971, 14.133)
    const heavy = gate(t, 13.732, 13.949, 14.035, 14.438)
    const close = smooth(11.78, 13.89, t)
    const pl = gate(t, 11.16, 11.348, 13.821, 13.966)
    const fire = decay(d, 5.72) + 1.37 * decay(t - 13.94, 6.154)
    const from = V(-2.647, 3.824, -0.44)
    const high = V(-4.375, 6.74, -0.811)
    const star = EYE.clone().setY(0.093)
    if (c > 0) {
      const activity = contact * (0.66 + close * 0.417) * wobble
      this.bolt(from, star, 0.029, 1.18 * activity, 13 + flash, 0.032, 45, 2, white)
      this.bolt(from, star, 0.049, 1.467 * activity, 18 + frame, 0.045, 43, 3)
      this.bolt(from, star, 0.038, 1.738 * activity, 17 + flash, 0.097, 46, 3)
      fx.beam(from, star, 0.082, white, activity * 1.426, 3)
      fx.beam(from, star, 0.384, ICE, activity * 0.45, 4, 0.14)
      fx.beam(player.grip, star, 0.693, ICE, activity * 1.32, 4, 0.419)
      this.bolt(player.grip, star, 0.079, 1.734 * activity, 26 + frame, 0.13, 24, 2)
      const j = fire * 0.717 + heavy * 0.89
      fx.beam(high, star, 0.909, ICE, j * 2.427, 4, 0.44)
      fx.beam(high, star, 0.269, white, j * 2.732, 3)
      for (let k = 0; k < 4; k++)
        this.bolt(high, star, 0.127 - k * 0.021, 2.331 * j, flash + 33 * k, 0.036 + k * 0.033, 40, 4)
      // Branches jump between armour, grip, and ground.
      const rand = rng(127 * flash)
      for (let i = 0; i < 7; i++) {
        const start = i % 2 ? enemy.center : player.center
        const end = start.clone().add(V(rand() * 1.113 - 0.634, rand() * 1.85 - 1.149, rand() * 1.241 - 0.54))
        this.bolt(start, end, 0.052, activity * 1.527, flash + i * 2, 0.217, 16, 1, ICE)
      }
      const glow = (0.78 + close * 0.49) * wobble * contact + heavy
      front.flare(star, 0.868 + 0.466 * close, ICE, glow, 1.14)
      front.card(star, 0.677 + 0.922 * close, 0.645 + 0.5 * close, core, glow * 2.184, 5)
      fx.card(star, 1.58, 1.455, violet, glow * 1.861)
      const r = radius(t)
      if (r > 0.05) this.ring(t, r, pl * (0.65 + 0.81 * close), 193 + floor(t * 11))
      if (pl > 0.02) {
        for (let i = 0; i < 18; i++) {
          const phase = t * 0.974 + i * 2.399
          const alpha = 0.267 + 0.16 * sin(phase * 5)
          const point = ring(r * 0.893, phase, 0.087)
          mist.card(point, 0.592, 0.297, coolMist, alpha * pl, 8, 0.11 * cos(phase), alpha * 0.441)
          if (i % 3 === 1) {
            const sm = ring(0.893, phase, 0.37 + 0.63 * (0.5 + sin(t * 6 + i) * 0.5))
            mist.card(sm, 0.79, 0.822, coolMist, alpha * pl * 0.991, 8, phase, alpha * 0.48)
          }
        }
      }
    }
    // Two expanding, short-lived shock fronts with high, branching leaders.
    for (const at of [11.16, 13.94]) {
      const dt = t - at
      if (dt < 0 || dt > 0.825) continue
      const explosive = at > 13 ? 1.23 : 1
      const k = 1 - smooth(0.087, 0.81, dt)
      const radius = (1 - Math.exp(-dt * 3.847)) * 6.992
      if (dt < 0.63) this.ring(t, radius, 1.394 * k, frame, 1)
      const r = rng(84 + floor(t * 11))
      for (let i = 0; i < 13; i++) {
        const ang = (i * TAU) / 13 + s.t * 0.107
        const away = (0.57 + sin(i * 17 + t) * 0.366) * radius + 0.048
        const start = ring(away * 0.76, ang, 0.054)
        const end = ring(away + 0.28 + r() * 1.841, ang + 0.182 * sin(i * 3 + t))
        end.y = 0.052
        const mid = start
          .clone()
          .lerp(end, 0.5)
          .add(V(r() * 0.59 - 0.27, 0.198 + r() * 0.859, 0))
        const w = 0.059 * explosive * (1 - dt * 0.793)
        this.bolt(start, mid, w, 2.13 * k, frame + i * 37, 0.14, 11, 1, edge, true)
        this.bolt(mid, end, w, 1.693 * k, flash + i * 41, 0.13, 13, 1, edge, true)
        fx.card(end, 0.366, 0.427, white, k * 0.96, 5)
      }
      front.flare(star, 1.364 * explosive, ICE, k * 0.713)
    }
  }
}
const coolMist = V(0.279, 0.23, 0.41)
