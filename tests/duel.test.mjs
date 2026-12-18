import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Line3, PerspectiveCamera, Scene } from 'three'
import { readRigs, readSops } from '../src/assets.js'
import { Fighter } from '../src/fighter.js'
import {
  chapterOf,
  chapters,
  hits,
  duration,
  attackOrigin,
  sample,
  motionTime,
  V,
  EYE,
  FAULT
} from '../src/timeline.js'
import { cameraPose } from '../src/camera.js'
import { Playback } from '../src/playback.js'

const data = (name) =>
  Uint8Array.from(readFileSync(new URL(`../public/assets/${name}.bin`, import.meta.url))).buffer
const rigs = readRigs(data('duel'))
const actors = rigs.map((rig) => new Fighter(rig, new Scene(), new Scene(), {}))
const [hero, boss] = actors
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`)
function pose(t) {
  const s = sample(t)
  hero.pose(s, s.hero)
  boss.pose(s, s.boss)
  return s
}

test('6 chapters, 15 ordered contacts and a monotone animation clock with local hit stops', () => {
  assert.equal(chapters.length, 6)
  assert.equal(hits.length, 15)
  for (const [i, [at]] of chapters.entries()) {
    assert.equal(chapterOf(at), i)
    assert.equal(chapterOf(at - 0.01), Math.max(0, i - 1))
  }
  for (const [i, h] of hits.entries()) {
    assert.ok(h.time > (hits[i - 1]?.time || 0))
    assert.ok(h.hold > 0 && h.time + h.hold + 0.155 < (hits[i + 1]?.time || duration))
    for (const f of [0, 0.25, 0.5, 0.999]) near(motionTime(h.time + h.hold * f), h.time)
    near(motionTime(h.time + h.hold + 0.157), h.time + h.hold + 0.157)
  }
  for (let i = 1; i <= duration * 1000; i++) {
    const time = i / 1000
    assert.ok(motionTime(time) >= motionTime(time - 0.001) - 1e-10)
    assert.ok(motionTime(time) <= time + 1e-10)
  }
})

test('Houdini caches retain arc topology, conductive path and disconnected fracture interiors', () => {
  const { arc, path, cells } = readSops(data('impact'))
  assert.equal(arc.index.count, 870 * 3)
  assert.ok(Math.max(...arc.index.array) < arc.attributes.position.count)
  assert.equal(path.length, 2049)
  assert.ok(path.flat().every(Number.isFinite))
  assert.equal(cells.length, 124)
  assert.equal(
    cells.reduce((n, x) => n + x.triangles.length, 0),
    3228
  )
  for (const c of cells) {
    assert.ok(c.count >= 4 && c.origin.toArray().every(Number.isFinite))
    assert.ok(c.triangles.some((t) => t.inside))
  }
  assert.throws(() => readSops(data('impact').slice(0, -2)))
})

test('all Sculta vertices have a joint and indices reference retained vertices', () => {
  assert.deepEqual(
    rigs.map((r) => r.id),
    ['wraith', 'warden']
  )
  assert.equal(
    rigs.reduce((n, r) => n + r.indices / 3, 0),
    20328
  )
  for (const rig of rigs) {
    assert.equal(Object.keys(rig.origins).length, 16)
    const { surface, position } = rig.geometry.attributes
    assert.equal(surface.count, position.count)
    assert.ok(Math.max(...rig.geometry.index.array) < position.count)
    for (let i = 0; i < surface.count; i++) assert.ok(surface.getW(i) >= 0 && surface.getW(i) < 16)
  }
  assert.throws(() => readRigs(data('duel').slice(0, -12)))
})

test('first six cuts hit the armour and stay frozen through contact', () => {
  for (const h of hits.slice(0, 6)) {
    pose(h.time)
    const point = attackOrigin(h)
    const blade = new Line3(hero.grip, hero.tip)
    assert.ok(blade.closestPointToPoint(point, true, V()).distanceTo(point) < 0.09)
    assert.ok(boss.center.distanceTo(point) < 0.31)
    const tip = hero.tip.clone()
    pose(h.time + h.hold * 0.97)
    near(hero.tip.distanceTo(tip), 0)
  }
})
test('sword release and catch are continuous, dive and slam lock to the floor', () => {
  for (const t of [4.422, 5.922]) {
    pose(t - 0.0001)
    const grip = hero.grip,
      tip = hero.tip
    pose(t + 0.0001)
    assert.ok(hero.grip.distanceTo(grip) < 0.02)
    assert.ok(hero.tip.distanceTo(tip) < 0.02)
  }
  for (let i = 0; i <= 32; i++) {
    pose(8.4 + (0.54 * i) / 32)
    near(hero.tip.distanceTo(FAULT), 0)
    pose(11.16 + (2.78 * i) / 32)
    near(hero.tip.distanceTo(EYE), 0)
  }
})
test('poses and camera projections remain finite at 120 Hz, including reverse seeks', () => {
  const camera = new PerspectiveCamera(34, 16 / 9, 0.084, 130)
  function frame(t) {
    const s = pose(t)
    cameraPose(s, camera, { az: 0, el: 0, zoom: 1 })
    return actors
      .flatMap((a) => a.joints.flatMap((m) => m.elements))
      .concat(camera.projectionMatrix.elements, camera.matrixWorld.elements)
  }
  const before = frame(8.532)
  for (let i = 0; i <= duration * 120; i++) {
    const t = i / 120
    assert.ok(frame(t).every(Number.isFinite), `non-finite pose at ${t}`)
  }
  assert.deepEqual(frame(8.532), before)
  for (const ratio of [320 / 568, 390 / 844, 16 / 9, 21 / 9]) {
    camera.aspect = ratio
    for (const h of hits) {
      frame(h.time + 0.025)
      const p = attackOrigin(h).project(camera)
      assert.ok(Math.abs(p.x) < 0.94 && Math.abs(p.y) < 0.81, `lost contact point at ${h.time}s`)
    }
  }
})
test('time, loop, rate and pausing keep a shared position without accumulating drift', () => {
  let now = 0
  const clock = new Playback()
  clock.clock = () => now
  clock.play(14.9)
  now = 1
  near(clock.time, 0.5)
  clock.setRate(0.25)
  now = 2
  near(clock.time, 0.75)
  clock.pause()
  now = 22
  near(clock.time, 0.75)
  clock.setLoop(false)
  clock.play(15.3)
  now = 23
  assert.equal(clock.finished, true)
  near(clock.time, duration)
  clock.pause()
  clock.play()
  near(clock.time, 0)
  clock.setLoop(true)
  clock.setRate(1.5)
  now += (duration * 50) / 0.75 + 0.5
  near(clock.time, 0.75)
})
test('suspending the output device does not change the time origin', () => {
  const clock = new Playback()
  Object.assign(clock, {
    device: { state: 'running', currentTime: 42 },
    sound: true,
    playing: true,
    start: 2,
    epoch: 41
  })
  near(clock.time, 3)
  clock.device.state = 'suspended'
  near(clock.time, 3)
  clock.device.state = 'running'
  clock.device.currentTime += 0.2
  near(clock.time, 3.2)
})
