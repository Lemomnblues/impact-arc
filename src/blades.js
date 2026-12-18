import * as T from 'three'
import { U, common, SUN, RED } from './light.js'
import { transparent } from './flux.js'
import { V, PI, TAU, attackOrigin, arcDir, smooth, gate, decay, mix, hits, rng } from './timeline.js'

const { sin, cos, abs, exp, max } = Math
const GOLD = V(1, 0.49, 0.13),
  WHITE = V(1, 0.827, 0.712),
  rose = V(1, 0.159, 0.25)

const vertex = `
uniform vec3 center;
uniform vec4 geom;
uniform vec4 curve;
uniform float seed;
varying vec2 st;
varying float y;
void main(){
  // position.x is phase, y is the blade inset, z is the Houdini rail camber.
  float u=clamp(position.x,0.,1.);
  float v=clamp(position.y,0.,1.);
  float lobe=pow(max(.0,sin(3.14159265*u)),.684);
  float w=geom.w*lobe*(.44+.82*u);
  float theta=geom.x-geom.y*(1.-u)-.064*v*lobe*sign(geom.y);
  float r=geom.z+curve.y*(u-1.)-w*v;
  r+=.004*sin(u*44.+seed*35.)+.007*sin(28.*u+seed*7.);
  float lift=w*position.z;
  float z=sin(theta)*r;
  vec3 p=center+vec3(cos(theta)*r,z*sin(curve.x)+cos(curve.x)*lift,z*cos(curve.x)-sin(curve.x)*lift);
  p.y+=curve.z*(u-1.)+curve.w*lobe;
  y=p.y;
  st=vec2(u,v);
  p.y=max(.009,p.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
const fragment =
  common +
  `
varying vec2 st;
varying float y;
uniform float seed;
uniform float gain;
uniform float style;
uniform float erosion;
uniform float tail;
void main(){
  float u=sat(st.x), v=sat(st.y);
  float edge=smoothstep(-.41,.011,y);
  float slide=now*1.24+seed;
  vec2 warp=vec2(.772*u-slide*.57,.496*v+seed*11.);
  float f=n2(warp);
  float v1=sat(v+(f-.5)*.321*v+.014*sin(14.*u+seed));
  vec4 sample1=texture2D(noiseMap,vec2(u*.283-slide*.083,v1*3.724+seed));
  float filament=n2(vec2(u*.83-slide*.39,v1*3.211+seed*7.07));
  float noise=filament*.32+sample1.r*.4+f*.28;
  float breakup=smoothstep(erosion-.18,erosion+.168,noise+.3*u-.123*v);
  float e=smoothstep(tail-.06,tail+.231,u)*(1.-smoothstep(.97,1.,u))*edge;
  float body=pow(max(0.,1.-v1),2.28);
  float hot=(1.-smoothstep(.014,.094,v1))*.881+exp(-v1*45.);
  float core=exp(-abs(v1-.162)*21.)*(.252+1.071*sample1.g);
  float thread=pow(max(0.,cos(128.*v1+f*3.32+u*5.14)),11.)*.36;
  float shell=body*pow(sat(noise*2.13-.124),2.);
  float scratches=smoothstep(.517,.741,filament)*body;
  vec3 fire=mix(vec3(1.,.071,.007),vec3(1.,.282,.018),sat(1.82*f-.253));
  vec3 glaze=mix(vec3(1.,.27,.199),vec3(1.,.683,.981),sat(u+f-.46));
  vec3 c=glaze*hot*1.71;
  c+=vec3(1.,.334,.036)*core*1.67;
  c+=fire*(.32*shell+.093*body+thread*body*2.651+scratches*1.21);
  c+=vec3(1.,.479,.198)*exp(-abs(v1-.713)*81.)*smoothstep(.433,.79,f)*.51;
  if(style>.5 && style<1.5) {
    c=mix(vec3(1.,.086,.01),vec3(1.,.796,.5),u)*(.55*body+.63*hot+scratches);
  }
  if(style>1.5 && style<2.5){
    c=mix(vec3(.898,.106,.159),vec3(1.,.55,.077),u+.16)*(core*1.62+shell*.91+hot*1.32+scratches*1.39);
    c+=vec3(.594,.432,.819)*hot;
  }
  if(style>2.5 && style<3.5) {
    c*=vec3(1.,.616,.46);
    c+=fire*pow(sat(noise*2.-.292),3.)*body*1.38;
  }
  if(style>3.5)c=vec3(.399,.31,1.)*(core+hot*1.98+shell*.32+thread+scratches);
  float flicker=.649+.54*f;
  c*=.17+.89*smoothstep(.271,.664,noise*.51+sample1.r*.49+hot*.35);
  c+=vec3(1.,.314,.113)*exp(-abs(v1-.429)*99.)*smoothstep(.46,.662,filament);
  float outGain=gain*e*flicker*breakup;
  gl_FragColor=vec4(c*outGain,.173*sat(outGain)*body);
}`

// All crescents share one Houdini mesh. A new phase only changes its local polar map.
class Sweep {
  constructor(g, scene, env) {
    this.u = {
      ...env,
      center: U(V()),
      geom: U(new T.Vector4()),
      curve: U(new T.Vector4()),
      gain: U(1),
      seed: U(0),
      style: U(0),
      erosion: U(0),
      tail: U(0)
    }
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({ uniforms: this.u, vertexShader: vertex, fragmentShader: fragment, ...transparent })
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 5
    scene.add(this.mesh)
  }
  set(
    p,
    head,
    span,
    r,
    width,
    tilt,
    power,
    seed,
    style = 0,
    tail = 0,
    erode = 0.07,
    taper = 0.18,
    fall = 0.5,
    curve = 0
  ) {
    const u = this.u
    this.mesh.visible = power > 0.001
    u.center.value.copy(p)
    u.geom.value.set(head, span, r, width)
    u.curve.value.set(tilt, taper, fall, curve)
    u.gain.value = power
    u.seed.value = seed
    u.style.value = style
    u.erosion.value = erode
    u.tail.value = tail
  }
}

export class Blades {
  constructor(scene, assets, uniforms, fx, front) {
    this.fx = fx
    this.front = front
    this.ribbons = Array.from({ length: 10 }, () => new Sweep(assets.arc, scene, uniforms))
    this.add = (...args) => this.ribbons[this.used++].set(...args)
  }
  render(s, player) {
    const { cut, t, a, wheel, hero, second } = s,
      { fx, front, add } = this
    this.used = 0
    if (cut) {
      const { h, i, d, w, angle } = cut
      const side = h.side,
        strength = smooth(-0.152, -0.023, d) * (1 - smooth(0.018, 0.18, d))
      const p = V(hero.p.x + 0.056, 1.253, hero.p.z)
      const span = side * mix(0.66, [3.749, 5.14, 4.25, 3.763, 5.64, 4.521][i], smooth(-0.16, 0.015, d))
      const head = angle + side * 0.112
      const l = smooth(0.0, 0.166, d)
      const radius = 2.789 + w * 0.152
      const breadth = 1.143 * w
      const tilt = h.tilt
      const power = strength * (0.935 + 0.175 * w)
      add(p, head, span, radius, breadth, tilt, power, i, 0, l * 0.65, 0.227 + l * 0.63, 0.531, 0.729, -0.062)
      add(
        p,
        head - 0.09 * side,
        span * 1.13,
        radius + 0.082,
        0.071,
        tilt + 0.004,
        power * 0.873,
        i,
        1,
        l * 0.65,
        0.46 + l * 0.42,
        0.462,
        0.741,
        -0.071
      )
      add(
        p,
        head - 0.45 * side,
        span * 0.916,
        radius - 0.197,
        0.174,
        tilt - 0.035,
        power * 0.814,
        i + 8,
        1,
        l * 0.65,
        0.412 + l * 0.493,
        0.489,
        0.767,
        -0.098
      )
      // Clip the motion to the blade. Independent edge streaks finish the cut.
      fx.beam(player.grip, player.tip, 0.051, WHITE, 0.992 * power, 3)
      const rnd = rng(143 + i * 8)
      for (let k = 0; k < 26; k++) {
        const u = 0.211 + rnd() * 0.562
        const dir = head - span * u
        const rise = rnd(),
          v = rnd(),
          ir = radius - 0.277 * u + v * 0.093
        const end = arcDir(dir, tilt).multiplyScalar(ir)
        const reach = V(-sin(dir), sin(tilt) * cos(dir), cos(tilt) * cos(dir)).multiplyScalar(
          side * (0.09 + rise * 0.64)
        )
        const q = p.clone().add(end)
        q.y = max(0.012, q.y - u * 0.985 - 0.076 + v * 0.032)
        const launch = q.clone().addScaledVector(reach, -0.3)
        q.addScaledVector(reach, -1)
        q.y += rise * rise * 0.183
        fx.beam(q, launch, 0.004 + v * 0.01, GOLD, strength * (0.67 + v * 1.61))
      }
    }
    if (t < 10.2) {
      for (const [index, h] of hits.entries()) {
        const d = t - h.time
        if (d < 0 || d > 0.373 || index > 12) continue
        const p = attackOrigin(h)
        const w = h.weight
        const hit = decay(d, 10.62) * w
        const line = V(1, -0.258, 0.603).normalize()
        if (index === 1 || index === 2 || index === 4)
          line.set(0.244, -0.854, index === 2 ? 0.43 : -0.158).normalize()
        if (index === 3) line.set(0.94, 0.076, -0.326)
        if (index < 6 || index === 11) {
          const mult = 1 + 0.748 * smooth(0, 0.113, d)
          const begin = p.clone().addScaledVector(line, -1.335 * mult)
          const tip = p.clone().addScaledVector(line, 1.624 * mult)
          const fade = (1 - smooth(0.071, 0.269, d)) * w
          front.beam(begin, tip, 0.131 * w, GOLD, fade * 2.764, 10, index, fade * 0.907)
          front.beam(begin, p.clone().addScaledVector(line, 0.372), 0.043 * w, WHITE, fade * 3.23, 0)
          fx.beam(begin, tip, 0.228 * w, RED, hit * 0.791, 4, index)
          const r = rng(index * 521)
          for (let k = 0; k < 13; k++) {
            const dir = line.clone().add(V(r() * 0.134 - 0.067, r() * 0.131 - 0.066, r() * 0.113 - 0.046))
            const base = p.clone().addScaledVector(dir, -r() * 1.036)
            const to = base.clone().addScaledVector(dir, -(0.164 + 0.566 * r()) * mult)
            front.beam(to, base, 0.005 + 0.018 * r(), k % 2 ? WHITE : GOLD, fade * (0.832 + 2.71 * r()))
          }
        }
        const size = (index > 6 && index < 11 ? 0.76 : 1.123) * w
        front.flare(p, size, SUN, hit * 1.263, index === 12 ? 1.534 : 1)
        // A few short, hot splinters lead the slower world-space sparks.
        if (d < 0.132 && (index < 7 || index === 11)) {
          const random = rng(211 * index + 8),
            n = 15
          for (let j = 0; j < n; j++) {
            const angle = (TAU * (j + random() * 0.72)) / n
            const direction = V(cos(angle), sin(angle), 0.43 * sin(1.84 * angle)).normalize()
            const distance = (1 - exp(-d * 15)) * w * (0.62 + random() * 1.592)
            const near = distance * (0.11 + 0.55 * random() + d * 1.8)
            const a = p.clone().addScaledVector(direction, near)
            const b = p.clone().addScaledVector(direction, distance)
            front.beam(
              a,
              b,
              0.008 + random() * 0.022,
              j % 2 ? SUN : WHITE,
              hit * (1 - smooth(0.059, 0.132, d)) * 3.56
            )
          }
        }
      }
      // Wind-up stars and inward arcs on the grip.
      for (const [center, len] of [
        [3.178, 0.338],
        [6.666, 0.249],
        [7.98, 0.47]
      ]) {
        const d = t - center
        if (abs(d) > len * 1.29) continue
        const k = gate(d, -len, -0.03, 0.038, len)
        const p = player.grip.clone()
        if (center > 7.7) p.lerp(player.tip, 0.656)
        front.flare(p, 0.79 + 0.411 * k, SUN, k * 1.523, 1.12)
        const view = s.second ? 0.81 : -0.75
        for (let i = 0; i < 2; i++) {
          const r = 0.617 + 0.328 * k
          const q = p.clone().addScaledVector(V(cos(view), 0, -sin(view)), r * (i * 2 - 1))
          fx.card(q, 0.107, 0.373, SUN, k * 0.71, 5, (i * 2 - 1) * 0.062)
        }
      }
      // Lunging red-gold thrust and fine after-image.
      if (t > 3.268 && t < 4.09) {
        const d = t - 3.4
        const p = attackOrigin(hits[6])
        const dir = V(1, 0.133, -0.039).normalize()
        const start = p.clone().addScaledVector(dir, -6.02 + 1.89 * smooth(0.198, 0.611, d))
        const end = p.clone().addScaledVector(dir, -5.31 + 8.78 * smooth(-0.093, 0.042, d))
        const impact = gate(d, -0.124, -0.007, 0.086, 0.354)
        const glow = gate(d, -0.105, 0.026, 0.172, 0.676)
        fx.beam(start, end, 0.788, rose, 1.79 * impact, 4, 1.5)
        fx.beam(start, end, 0.272, SUN, glow * 2.046, 1, 0, 0.85)
        fx.beam(start, end, 0.083, WHITE, impact * 4, 3)
        const rnd = rng(514)
        for (let j = 0; j < 26; j++) {
          const h = rnd() * 0.181 - 0.085,
            b = rnd() - 0.54
          const p0 = start.clone().add(V(rnd() * 3.5, h, b * 0.313))
          const p1 = end.clone().add(V(-rnd() * 3.132, h * 1.486, b * 0.474))
          fx.beam(p0, p1, 0.006 + rnd() * 0.027, j % 2 ? GOLD : rose, glow * 2)
        }
      }
      if (wheel) {
        const k = gate(a, 4.418, 4.596, 5.71, 5.924)
        const r = 2.027
        for (let i = 0; i < 2; i++) {
          const head = wheel.angle + i * PI
          add(wheel.p, head, 2.731, r, 0.811, wheel.tilt, 1.684 * k, i, 2, 0.033, 0.214, 0.351, 0.02, 0.01)
          add(
            wheel.p,
            head + 0.056,
            2.918,
            r + 0.064,
            0.11,
            wheel.tilt,
            k * 1.01,
            i + 2,
            1,
            0.031,
            0.359,
            0.273,
            0.012,
            0.01
          )
          const tip = wheel.p.clone().addScaledVector(arcDir(head, wheel.tilt), r)
          fx.beam(wheel.p, tip, 0.059, WHITE, k * 3.571, 3)
          if (tip.y < 0.5) {
            tip.y = 0.043
            front.flare(tip, 0.454, GOLD, k * 0.83, 0.57)
          }
        }
        fx.card(wheel.p, 0.72, 0.72, SUN, 0.626)
      }
      if (a > 6.49 && a < 7.399) {
        const d = a - 6.9
        const power = gate(d, -0.252, -0.11, 0.014, 0.337)
        const p = V(hero.p.x, 1.12, 0.032)
        const progress = smooth(-0.228, 0.016, d)
        const length = mix(0.51, 6.131, progress)
        const l = smooth(0.014, 0.293, d)
        add(
          p,
          hero.sweep + 0.123,
          length,
          4.981,
          1.338,
          0.092,
          power * 1.18,
          7,
          2,
          l * 0.689,
          0.12 + l * 0.727,
          0.17,
          0.98,
          -0.18
        )
        add(
          p,
          hero.sweep + 0.026,
          length * 1.018,
          5.082,
          0.142,
          0.102,
          power,
          6,
          1,
          l * 0.41,
          0.233 + l * 0.63,
          0.14,
          0.915,
          -0.205
        )
        add(
          p,
          hero.sweep - 0.46,
          length * 0.911,
          4.84,
          0.419,
          0.139,
          power,
          2,
          1,
          l * 0.488,
          0.451 + l * 0.537,
          0.26,
          1.14,
          -0.217
        )
        fx.beam(
          player.grip,
          p.clone().addScaledVector(arcDir(hero.sweep, 0.092), 5.5),
          0.166,
          GOLD,
          2.11 * power,
          1
        )
      }
      if (a > 8.129 && a < 8.874) {
        const d = a - 8.4
        const k = gate(d, -0.269, -0.067, 0.018, 0.443)
        const p = V(-1.671, 1.227, 0.056)
        const head = hero.slam
        const l = smooth(0, 0.399, d)
        const lean = 0.16 * smooth(-0.227, -0.013, d)
        add(
          p,
          head,
          -3.373,
          3.58,
          1.314,
          PI * 0.5 - lean,
          k * 1.301,
          8,
          3,
          l * 0.798,
          0.172 + l * 0.68,
          -1.64,
          0.883,
          0.043
        )
        add(
          p,
          head - 0.025,
          -3.41,
          3.676,
          0.238,
          PI * 0.5 - lean,
          k * 1.25,
          1,
          2,
          l,
          0.202 + l * 0.691,
          -1.68,
          0.93,
          0.048
        )
        add(
          p,
          head + 0.041,
          -3.08,
          3.34,
          0.297,
          PI * 0.5 - lean + 0.031,
          k * 0.888,
          0,
          1,
          l,
          0.312 + l * 0.551,
          -1.67,
          0.63,
          0.051
        )
        add(
          p,
          head + 0.08,
          -2.962,
          2.75,
          0.18,
          PI * 0.5 - lean + 0.051,
          k * 0.691,
          2,
          1,
          l,
          0.25 + l * 0.63,
          -1.24,
          0.6,
          0.083
        )
      }
    }
    if (second && t > 14.014) {
      const k = gate(t, 14.034, 14.182, 14.561, 15.639)
      const p = V(3.503, 0.151, -0.632)
      const head = 2.848 + 0.16 * sin(t * 7.5)
      add(p, head, 2.08, 1.93, 0.436, 0.015, k * 0.991, 7, 3, 0.032, 0.412, 0.113, 0.057, -0.066)
      add(p, head + 0.144, 2.227, 2.061, 0.112, 0.007, k * 0.918, 11, 1, 0.095, 0.51, 0.2, 0.103, 0.0)
    }
    for (let i = this.used; i < this.ribbons.length; i++) this.ribbons[i].mesh.visible = false
  }
}
