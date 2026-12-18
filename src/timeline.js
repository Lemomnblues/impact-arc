import { Vector3 } from 'three'
import score from './score.json' with { type: 'json' }

export const { duration, hits, chapters } = score
export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export const PI = Math.PI,
  TAU = 2 * PI
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const mix = (a, b, x) => a + (b - a) * x
export const ramp = (a, b, t) => clamp((t - a) / (b - a))
export function smooth(a, b, t) {
  const x = ramp(a, b, t)
  return x * x * (3 - 2 * x)
}
export const gate = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t))
export const decay = (age, speed) => (age < 0 ? 0 : Math.exp(-age * speed))
export const arcDir = (a, tilt) => V(Math.cos(a), Math.sin(a) * Math.sin(tilt), Math.sin(a) * Math.cos(tilt))
// Angular interpolation keeps the edge moving through a reversal without
// the speed spike of a normalised linear blend between opposing directions.
export function turnTo(from, target, weight) {
  from.normalize()
  if (weight <= 0) return from
  if (weight >= 1) return from.copy(target).normalize()
  const axis = V().crossVectors(from, target)
  if (axis.lengthSq() < 1e-10) {
    if (from.dot(target) > 0) return from
    axis.crossVectors(from, Math.abs(from.y) < 0.8 ? V(0, 1, 0) : V(1, 0, 0))
  }
  return from.applyAxisAngle(axis.normalize(), from.angleTo(target) * weight)
}
const { sin, cos, exp, max } = Math
export function track(t, keys, ease = 1) {
  let n = 1
  while (n < keys.length - 1 && keys[n][0] < t) n++
  const a = keys[n - 1],
    b = keys[n],
    f = ramp(a[0], b[0], t)
  return mix(a[1], b[1], mix(f, f * f * (3 - 2 * f), ease))
}
export function rng(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export const chapterOf = (t) =>
  Math.max(
    0,
    chapters.findLastIndex(([at]) => at <= t + 0.00001)
  )

// Local time stops at contact, then catches up smoothly. The camera, sound, flash
// and free-moving debris still run on wall time. This also works in reverse scrubs.
export function motionTime(t) {
  const last = hits.findLast((h) => h.time <= t)
  if (!last) return t
  const dt = t - last.time
  if (dt < last.hold) return last.time
  return t - last.hold * (1 - smooth(last.hold, last.hold + 0.155, dt))
}

const cuts = hits.slice(0, 6)
const spacing = [0, 0.354, 0.71, 1.025, 1.34, 1.79, 2.45]
const lateral = [0.03, -0.18, 0.18, -0.03, 0.22, -0.14]
export const spring = (d, speed = 8) => (d < 0 ? 0 : Math.sin(d * 19) * Math.exp(-d * speed))
export const EYE = V(1.55, 0.05, 0.12)
export const FAULT = V(1.566, 0.047, -0.061)

export function attackOrigin(h) {
  const i = cuts.indexOf(h)
  if (i >= 0) return V(0.68 + spacing[i] - 0.27, 1.44 + (i === 2 ? 0.13 : 0), 0)
  switch (h.action) {
    case 'thrust':
      return V(2.96, 1.43, 0)
    case 'wheel':
      return V(3.6 + (h.time - 4.67) * 0.43, 1.54, 0)
    case 'sweep':
      return V(3.94, 1.47, 0.07)
    case 'slam':
      return FAULT.clone()
    case 'dive':
    case 'nova':
      return EYE.clone()
  }
}

function resetPose(p, boss = false) {
  return {
    p,
    boss,
    yaw: boss ? PI * 0.5 : -PI * 0.5,
    twist: 0,
    bend: boss ? 0.16 : 0.27,
    roll: 0,
    look: 0,
    hip: boss ? 0.876 : 0.8,
    stance: boss ? 0.24 : 0.39,
    step: 0,
    footLift: 0,
    leap: 0,
    brace: 0,
    aim: boss ? V(-0.94, -0.31, -0.2) : V(-0.91, -0.29, 0.29),
    reach: 0,
    raise: 0,
    handBack: 0,
    toss: 0,
    trail: 0,
    hit: 0,
    weaponLight: 0,
    energy: 0,
    hurt: 0,
    dissolve: 0,
    recoil: 0
  }
}

function duel(a, t) {
  const hero = resetPose(V(-1.97, 0, 0)),
    boss = resetPose(V(0.68, 0, 0), true)
  const stride = sin(a * 13.1)
  let cut,
    slide = 0
  for (const [i, h] of cuts.entries()) {
    const d = a - h.time,
      w = h.weight
    const advance = spacing[i + 1] - spacing[i]
    boss.p.x += advance * smooth(0, 0.17, d)
    hero.p.x += advance * smooth(0.051, 0.28, d)
    slide += lateral[i] * gate(d, -0.2, -0.03, 0.06, 0.246)
    if (d < -0.23 || d > 0.3) continue
    const wind = i === 3 ? 0.135 : 0.199
    const drag = gate(d, -wind, -wind * 0.59, 0.056, 0.183)
    const hit = gate(d, -wind, 0, 0, 0.147)
    const arc = d < 0 ? -mix(3.35, 0, ramp(-wind, 0, d) ** 1.53) : 1.39 * (1 - exp(-d * 18))
    const angle = arc * h.side
    if (d >= -wind && d < 0.19) {
      const heading = arcDir(angle, h.tilt)
      const push = smooth(-wind, -wind + 0.065, d)
      const aim = clamp(push * (1 - smooth(0.071, 0.189, d)))
      turnTo(hero.aim, heading, aim)
      hero.twist += (-arc * 0.45 - 0.48) * h.side * drag
      hero.yaw += -arc * 0.195 * h.side * drag
      hero.roll += -0.26 * drag * h.side
      hero.bend += 0.2 * hit + 0.1 * drag
      hero.hip -= [0.103, 0.189, 0.048, 0.139, 0.182, 0.207][i] * drag
      hero.reach = max(hero.reach, drag)
      hero.trail = hero.reach * 1.4
      hero.raise += drag * ([0.088, 0.16, 0.269, 0.117, 0.038, 0.183][i] + 0.115 * sin(angle) * sin(h.tilt))
      hero.stance += 0.101 * hit
      hero.p.x += [0.179, 0.13, 0.223, 0.245, 0.196, 0.259][i] * hit
      const lift = gate(d, -wind * 0.73, -0.012, 0.028, 0.153)
      if (i === 2) {
        hero.p.y = 0.265 * lift
        hero.leap = lift * 0.77
        hero.bend -= lift * 0.31
        hero.roll -= 0.16 * lift
      }
      if (i === 4) hero.brace = lift * 0.9
      if (i === 5) {
        hero.bend += 0.308 * hit
        hero.twist -= 0.243 * hit
        hero.stance += 0.09 * hit
      }
      hero.step = sin(d * 17) * 0.07 * drag
      hero.footLift = 0.12 * gate(d, -wind, -0.091, -0.06, 0)
      hero.weaponLight = hero.reach * 0.76
      cut = { i, h, d, angle, w, heading }
    }
    if (d >= 0) {
      const react = spring(d + 0.025) * smooth(0, 0.023, t - h.time)
      boss.bend -= [0.58, 0.79, 0.91, 0.67, 0.48, 1.08][i] * w * react
      boss.roll += 0.711 * h.side * react
      boss.twist += 0.828 * h.side * react
      boss.hip -= 0.087 * gate(d, 0, 0.053, 0.085, 0.19)
      boss.recoil += react * w
      boss.step += react * 0.16
      boss.p.y += 0.112 * react * w + (i === 5 ? 0.228 * gate(d, 0, 0.095, 0.123, 0.295) : 0)
    }
  }
  hero.p.z = slide
  hero.p.x -= 0.46 * (1 - smooth(0, 0.277, a))
  hero.twist += 0.47 * (1 - smooth(0, 0.14, a))
  hero.hip += stride * 0.016
  boss.hip += 0.013 * sin(a * 5)
  if (a >= 2.335) {
    const release = smooth(2.335, 2.471, a)
    const back = gate(a, 2.49, 3.14, 3.14, 3.49)
    const dash = gate(a, 2.58, 2.86, 2.86, 3.12)
    const thrust = gate(a, 3.18, 3.4, 3.48, 4.013)
    const whirl = gate(a, 4.16, 4.48, 5.84, 6.07)
    hero.p.x = mix(
      hero.p.x,
      track(a, [
        [2.3, 0.23],
        [2.55, 0.005],
        [2.97, -2.56],
        [3.23, -2.78],
        [3.4, -1.94],
        [3.95, -2.99],
        [4.24, -3.34],
        [4.66, -2.94],
        [5.52, -3.17],
        [5.94, -3.49],
        [6.39, -3.36],
        [6.646, -0.75],
        [6.876, -0.675],
        [7.52, -0.83],
        [7.89, -1.39],
        [8.25, -0.98],
        [8.4, -0.76],
        [8.8, -1],
        [9.95, -1.47]
      ]),
      release
    )
    hero.p.z = mix(hero.p.z, 0.14 * sin(a * 5), release)
    hero.p.y = 0.36 * dash
    hero.leap = dash
    hero.bend = 0.265 + 0.54 * thrust + 0.15 * back + 0.13 * whirl
    hero.hip = mix(hero.hip, 0.806 - 0.185 * back - 0.24 * thrust - 0.108 * whirl + 0.02 * sin(a * 8), release)
    hero.twist = 0.79 * back - 0.98 * thrust
    hero.roll = -0.24 * thrust - 0.31 * back
    hero.stance = 0.37 + 0.212 * thrust
    const ready = turnTo(hero.aim, V(-0.93, -0.27, 0.26), release)
    turnTo(turnTo(ready, V(-0.35, -0.08, 0.965), back), V(1, 0.11, -0.045), thrust)
    hero.handBack = back
    hero.reach = thrust
    hero.trail = thrust + dash
    hero.weaponLight = thrust
    hero.step = thrust * 0.164
    boss.p.x = 3.13 + 0.644 * smooth(3.4, 3.65, a) + 0.49 * smooth(4.69, 5.69, a)
    boss.bend -= 0.52 * gate(a, 3.4, 3.518, 3.58, 4.19)
    boss.recoil += 0.95 * gate(a, 3.39, 3.419, 3.58, 4.03)
    boss.p.y += 0.269 * gate(a, 3.4, 3.586, 3.61, 3.97)
    boss.leap = boss.p.y * 2.7
    if (a > 4) {
      const prep = gate(a, 4, 4.246, 4.345, 4.523)
      const cast = gate(a, 4.24, 4.517, 4.654, 4.96)
      const catchBlade = gate(a, 5.59, 5.918, 5.98, 6.18)
      turnTo(turnTo(hero.aim, V(0.01, 0.89, 0.45), prep), V(0.98, 0.13, 0.01), cast + catchBlade)
      hero.twist += prep * 1.29 - (cast + catchBlade) * 0.92
      hero.reach += cast + catchBlade + whirl * 0.42
      hero.bend += 0.36 * cast
      hero.roll -= 0.32 * prep
      hero.toss = whirl
      hero.raise = 0.17 * prep - 0.09 * whirl
      hero.weaponLight = 0.76 * whirl
      for (const h of hits.slice(7, 11)) {
        const d = a - h.time
        const f = spring(d + 0.009, 10) * smooth(0, 0.015, t - h.time)
        boss.bend -= 0.53 * f
        boss.twist += 0.51 * f
        boss.roll += 0.45 * f
        boss.recoil += 0.79 * f
        boss.p.y += 0.126 * f
      }
    }
    if (a >= 6.1) {
      const rush = gate(a, 6.276, 6.499, 6.55, 6.698)
      const curl = gate(a, 6.388, 6.624, 6.724, 6.901)
      const turn = gate(a, 6.57, 6.754, 7.03, 7.508)
      const swing = track(
        a,
        [
          [6.51, -4.64],
          [6.7, -4.38],
          [6.8, -2.97],
          [6.9, 0],
          [7.07, 1.65],
          [7.391, 2.59]
        ],
        0.35
      )
      turnTo(hero.aim, arcDir(swing, 0.11), turn)
      hero.p.y = 0.19 * rush
      hero.stance = 0.385 + 0.105 * turn
      hero.hip -= 0.24 * curl + 0.139 * turn
      hero.yaw -= swing * 0.63 * turn
      hero.twist += (-0.91 - swing * 0.27) * turn
      hero.bend += rush * 0.67 + turn * 0.312
      hero.roll -= turn * 0.41
      hero.reach += turn
      hero.trail += rush * 1.16 + turn
      hero.weaponLight = 0.94 * turn
      hero.sweep = swing
      const fly = gate(a, 6.9, 7.097, 7.114, 7.532)
      boss.bend -= 0.47 * fly
      boss.recoil += fly
      boss.twist += 0.45 * fly
      boss.p.y += 0.64 * fly
      boss.leap += fly
      boss.p.x += 1.06 * smooth(6.9, 7.24, a)
      boss.roll -= fly * 0.32
    }
    if (a >= 7.41) {
      const load = gate(a, 7.423, 7.695, 7.732, 7.918)
      const leap = gate(a, 7.682, 7.963, 8.064, 8.386)
      const slam = gate(a, 8.159, 8.397, 8.805, 9.83)
      const raise = gate(a, 7.662, 7.921, 8.137, 8.36)
      const angle = track(
        a,
        [
          [7.65, 3.45],
          [7.992, 2.89],
          [8.215, 2.827],
          [8.33, 1.73],
          [8.4, -0.319],
          [8.521, -0.39],
          [8.87, -0.366],
          [9.94, -0.258]
        ],
        0.29
      )
      const braced = gate(a, 7.67, 7.96, 9.381, 9.941)
      hero.slam = angle
      turnTo(hero.aim, arcDir(angle, PI / 2), braced)
      hero.hip = 0.795 - 0.259 * load - 0.358 * slam
      hero.bend = 0.264 + 0.36 * load - 0.583 * raise + 0.657 * slam
      hero.twist += 0.825 * load - 0.14 * raise - 0.65 * slam
      hero.stance = 0.406 + 0.214 * slam
      hero.p.y = leap * 1.41
      hero.brace = braced
      hero.leap = leap
      hero.reach = braced
      hero.raise = raise * 0.545 - 0.173 * slam
      hero.step = slam * 0.25
      hero.weaponLight = braced
      hero.trail = braced
      boss.recoil += 0.72 * gate(a, 8.48, 8.54, 8.97, 9.38)
      boss.p.x += 2.55 * smooth(8.46, 8.96, a)
      boss.p.y += 1.03 * gate(a, 8.474, 8.71, 8.744, 9.158)
      boss.bend -= 1.04 * smooth(8.47, 8.87, a)
      boss.roll += 0.84 * smooth(8.54, 8.993, a)
      boss.dissolve = smooth(8.69, 9.46, a)
    }
  }
  for (const h of hits.slice(0, 13)) {
    const d = t - h.time - (h.action === 'slam' ? 0.116 : 0)
    if (d < 0 || d > 1.3) continue
    boss.hurt = max(boss.hurt, h.weight * decay(d, 10.8))
    boss.hit = max(boss.hit, decay(d, 2.81) * Math.min(h.weight, 1.17))
  }
  return { hero, boss, cut }
}

function storm(a, t) {
  const cast = smooth(10.39, 10.682, a)
  const drop = ramp(10.969, 11.16, a) ** 2
  const explode = smooth(13.94, 14.35, a)
  const retreat = smooth(13.94, 14.459, a)
  const em = gate(t, 10.26, 10.472, 14.289, 15.569)
  const landing = gate(a, 11.024, 11.16, 11.231, 11.604)
  const hero = resetPose(
    V(
      mix(-3.58, -0.49, drop) - 1.18 * retreat,
      (3.218 + 1.024 * cast) * (1 - drop) + 0.274 * explode * (1 - retreat),
      0.089
    )
  )
  const boss = resetPose(
    V(
      0.72 + 4.31 * explode,
      0.041 + 0.23 * landing + 1.23 * gate(a, 13.94, 14.117, 14.137, 14.67),
      -0.26 + 0.47 * explode
    ),
    true
  )
  hero.yaw = -1.57 + 0.21 * cast - 0.46 * retreat
  hero.hip = 0.79 - 0.22 * landing - 0.116 * drop + 0.036 * sin(a * 4.23)
  hero.leap = 1 - drop
  hero.stance = 0.483 + 0.081 * drop
  hero.bend = 0.27 + 0.23 * cast + 0.47 * landing - 0.23 * retreat
  hero.roll = 0.24 - 0.57 * cast + 0.07 * sin(6 * a)
  hero.twist = 0.24 - 0.87 * cast + 0.49 * retreat
  hero.raise = 0.49 * (1 - drop) + 0.219 * drop - 0.25 * retreat
  hero.brace = 0.95
  hero.trail = 1
  hero.reach = 0.76
  hero.aim = V(0.964, 0.22, -0.12)
    .lerp(V(0.59, -0.81, 0.03), cast)
    .lerp(V(0.798, -0.592, 0.119), drop)
    .normalize()
  turnTo(hero.aim, V(-0.67, 0.36, 0.65), retreat)
  hero.weaponLight = em
  hero.energy = em * 0.72
  hero.step = 0.195 * drop
  boss.bend = 0.31 - 0.57 * landing - 0.61 * drop - 0.97 * explode + 0.08 * sin(a * 11.27)
  boss.twist = -0.22 - 0.442 * drop - 3.49 * explode
  boss.roll = -0.26 * drop + 0.084 * sin(a * 31) * drop - 0.91 * explode
  boss.recoil = 0.951 * drop
  boss.leap = explode
  boss.hit = gate(t, 11.149, 11.166, 13.992, 14.239) * (0.42 + 0.065 * sin(43 * a))
  boss.hurt = 0.12 * boss.hit + decay(t - 11.16, 8) + 1.41 * decay(t - 13.94, 7)
  boss.dissolve = smooth(14.079, 14.72, a)
  boss.energy = boss.hit * 0.2
  return { hero, boss }
}

export function wheelPose(a) {
  return {
    p: V(
      track(
        a,
        [
          [4.396, -2.32],
          [4.66, 3.335],
          [5.571, 3.919],
          [5.92, -2.72]
        ],
        0.4
      ),
      1.442 + 0.074 * cos(a * 18),
      0.08 + 0.23 * sin((a - 4.44) * 2.046)
    ),
    angle: ((a - 4.674) * TAU) / 0.305 - 1.06 * (1 - smooth(4.422, 4.61, a)) - 0.414 * smooth(5.8, 5.922, a),
    tilt: 1.986 + 0.092 * cos(a * 4.01),
    flight: gate(a, 4.422, 4.472, 5.856, 5.922)
  }
}
export function sample(t) {
  const a = motionTime(t),
    second = t >= 10.2
  const state = second ? storm(a, t) : duel(a, t)
  const h = hits.findLast((h) => h.time <= t)
  const age = h ? t - h.time : 99
  const strength = h?.weight || 0
  const toHit = (hits.find((h) => h.time > t)?.time ?? 100) - t
  return {
    t,
    a,
    second,
    ...state,
    h,
    age,
    strength,
    toHit,
    chapter: chapterOf(t),
    kick: strength * decay(age, 14.1),
    shock: strength * decay(age, 6.55),
    wheel: a > 4.422 && a < 5.922 ? wheelPose(a) : null
  }
}
