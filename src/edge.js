import * as T from 'three'
import { sample, smooth } from './timeline.js'
import { U, common } from './light.js'
import { transparent } from './flux.js'

// A short secondary trail follows the solved sword precisely, including the
// release, the catch and the ground pin. A fixed grid makes scrubbing repeatable.
const rate = 240,
  steps = 20
const vertex = `
varying vec2 st;
void main() {
  st=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
}`
const fragment =
  common +
  `
uniform float intensity;
varying vec2 st;
void main() {
  float life=1.-st.x;
  float radius=st.y;
  float grain=n2(vec2(st.x*.232-now*.383,radius*2.03+now*.12));
  float a=life*life*radius*intensity;
  float silk=smoothstep(.23,.84,grain)*.45;
  float hot=exp(-abs(radius-.989)*142.)*(1.19+1.22*grain);
  float mid=exp(-abs(radius-.898)*79.)*.534;
  float fiber=pow(max(0.,cos(radius*86.+st.x*4.+grain*.565)),7.)*.31;
  float striation=radius*radius*(fiber+silk+.091)+mid;
  vec3 light=mix(vec3(1.,.285,.036),vec3(.447,.382,1.),storm);
  vec3 edge=mix(vec3(1.,.764,.565),vec3(.72,.666,1.),storm);
  vec3 c=light*striation+edge*hot;
  gl_FragColor=vec4(c*a,.049*a);
}`

export class Edge {
  constructor(scene, uniforms) {
    this.cache = []
    this.env = { ...uniforms, intensity: U(0) }
    const index = [],
      uv = []
    for (let i = 0; i <= steps; i++) {
      const k = 2 * i
      uv.push(i / steps, 0, i / steps, 1)
      if (i < steps) index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
    }
    const geometry = new T.BufferGeometry()
    this.pos = new T.BufferAttribute(new Float32Array((steps + 1) * 6), 3).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('position', this.pos)
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.setIndex(index)
    const mat = new T.ShaderMaterial({
      uniforms: this.env,
      vertexShader: vertex,
      fragmentShader: fragment,
      ...transparent
    })
    this.mesh = new T.Mesh(geometry, mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 5
    scene.add(this.mesh)
  }
  // Compute historical arm solutions first. Stage then solves the current frame.
  before(s, actor) {
    const t = s.t
    this.mesh.visible = !(t < 0.03 || (t > 9.61 && t < 10.3) || (t > 11.34 && t < 13.94) || t > 14.704)
    if (!this.mesh.visible) return
    const frame = Math.floor(t * rate)
    let distance = 0,
      prev
    for (let i = 1; i <= steps; i++) {
      const k = Math.max(0, frame + 1 - i)
      if (!this.cache[k]) {
        const state = sample(k / rate)
        actor.pose(state, state.hero, true)
        this.cache[k] = [actor.grip, actor.tip]
      }
      const [p, q] = this.cache[k]
      this.pos.setXYZ(2 * i, p.x, p.y, p.z)
      this.pos.setXYZ(2 * i + 1, q.x, q.y, q.z)
      if (prev) distance += q.distanceTo(prev)
      prev = q
    }
    const strength = smooth(0.28, 2.82, distance)
    this.mesh.visible = strength > 0.001
    this.env.intensity.value = strength * (s.wheel ? 0.54 : 0.129 + 0.619 * s.hero.weaponLight)
  }
  after(actor) {
    if (!this.mesh.visible) return
    const p = actor.grip,
      q = actor.tip
    this.pos.setXYZ(0, p.x, p.y, p.z)
    this.pos.setXYZ(1, q.x, q.y, q.z)
    this.pos.needsUpdate = true
  }
}
