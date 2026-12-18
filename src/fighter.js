import * as T from 'three'
import { V, clamp, gate, smooth, arcDir, attackOrigin, EYE, FAULT, turnTo } from './timeline.js'
import { U, common } from './light.js'

const body = `
attribute vec3 tint;
attribute vec4 surface;
uniform mat4 joint[16];
uniform float weapon;
uniform float fade;
varying vec3 world;
varying vec3 n;
varying vec3 paint;
varying vec3 spec;
varying float blade;
vec4 skin() {
  mat4 m=joint[int(surface.w+.5)];
  vec4 wp=m*vec4(position,1.);
  n=normalize(mat3(m)*normal);
  paint=tint;
  spec=surface.xyz;
  blade=step(14.5,surface.w);
  world=wp.xyz;
  return wp;
}`
const armor =
  common +
  `
varying vec3 world;
varying vec3 n;
varying vec3 paint;
varying vec3 spec;
varying float blade;
uniform float weapon;
uniform float fade;
uniform float contact;
uniform float scorch;
uniform float charge;
uniform float boss;
void main(){
  float breakup=texture2D(noiseMap,world.xy*.73+world.z*.48).r;
  float flame=smoothstep(.03,.22,fade);
  if(fade>.0 && breakup<fade*1.31-.18) discard;
  vec3 N=normalize(n), V=normalize(cameraPosition-world);
  float rim=pow(1.-sat(dot(N,V)),2.37);
  float metal=spec.x, rough=spec.y;
  float nV=sat(dot(N,V));
  vec3 R=reflect(-V,N);
  vec3 key=normalize(vec3(-.38,.85,.28));
  vec3 fill=normalize(vec3(.42,.3,-.81));
  float keyLight=sat(dot(N,key));
  vec3 metalTint=mix(vec3(.92,.95,1.),sqrt(paint),metal*.84);
  vec3 lit=paint*(vec3(.103,.116,.163)+keyLight*vec3(.54,.55,.58)+sat(dot(N,fill))*.2);
  float sky=smoothstep(.29,.96,R.y);
  float streak=smoothstep(.68,.97,sin(R.x*5.+R.z*4.)*.49+.5);
  float gloss=mix(.14,1.,metal)*(1.-rough*.7);
  lit+=metalTint*(.008+.17*sky*sky*(.15+.86*streak))*gloss;
  lit+=metalTint*gloss*(pow(sat(dot(R,key)),mix(98.,14.,rough))*1.35+pow(sat(dot(R,fill)),48.)*.88);
  lit+=mix(vec3(.3,.41,.61),vec3(.66,.41,.267),boss)*rim*(.15+.71*sat(dot(N,fill))+.27*keyLight);
  lit+=paint*spec.z;
  for(int i=0;i<5;i++){
    vec3 D=lampPos[i]-world;
    float d=dot(D,D);
    vec3 L=D*inversesqrt(d+.001);
    float ndl=sat(dot(N,L));
    vec3 beam=lampColor[i]/(.58+d*1.53);
    float glint=pow(sat(dot(normalize(V+L),N)),mix(89.,10.,rough));
    lit+=beam*((paint*1.39+.064)*(.18+ndl)+glint*metalTint*gloss*2.9+rim*.53);
  }
  vec3 energy=mix(vec3(1.,.308,.069),vec3(.55,.437,1.),storm);
  vec3 white=mix(vec3(1.,.737,.39),vec3(.78,.73,1.),storm);
  float flicker=.926+.074*sin(now*69.+world.y*10.);
  lit+=blade*weapon*flicker*(paint*energy*.84+white*(.15+2.49*rim));
  float frag=pow(1.-nV,1.42);
  lit+=charge*flicker*(.055*energy+(.055+frag*.98)*white);
  lit+=mix(1.,.338,blade)*scorch*(energy*(.039+frag*.653)+white*rim*.96);
  lit+=mix(1.,.36,blade)*contact*(energy*(.287+keyLight*.247)+white*(.099+.91*frag));
  lit+=flame*vec3(1.73,.5,.09)*(.043+rim+.27*breakup);
  gl_FragColor=vec4(lit,1.);
}`

const yUp = V(0, 1, 0)
const tempMat = new T.Matrix4()
function axes(y, hint) {
  const x = V().crossVectors(y, hint)
  if (x.lengthSq() < 0.00001) x.crossVectors(y, V(0.19, 0.2433, 1))
  x.normalize()
  const z = V().crossVectors(x, y).normalize()
  return new T.Quaternion().setFromRotationMatrix(tempMat.makeBasis(x, y, z))
}
const rotation = (x, y, z) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ'))
// Analytic two-link chain. Project the pole onto the bend plane and keep both lengths fixed.
function solve(start, end, pole, a, b) {
  const ray = end.clone().sub(start)
  const r = clamp(ray.length(), Math.abs(a - b) + 0.003, a + b - 0.0008)
  ray.normalize()
  end.copy(start).addScaledVector(ray, r)
  const f = (a * a + r * r - b * b) / (2 * r)
  const offset = pole.clone().addScaledVector(ray, -pole.dot(ray)).normalize()
  return start
    .clone()
    .addScaledVector(ray, f)
    .addScaledVector(offset, Math.sqrt(Math.max(0, a * a - f * f)))
}
const down = V(0, -1, 0)
const identity = new T.Quaternion()
const one = V(1, 1, 1)

export class Fighter {
  constructor(def, scene, shadows, shared) {
    this.def = def
    this.names = Object.keys(def.origins)
    this.joints = this.names.map(() => new T.Matrix4())
    this.palette = Object.fromEntries(this.names.map((n, i) => [n, this.joints[i]]))
    this.boss = def.id === 'warden'
    this.size = this.boss ? 1.286 : 1.015
    const uniforms = (this.uniforms = {
      ...shared,
      joint: U(this.joints),
      boss: U(+this.boss),
      contact: U(0),
      scorch: U(0),
      fade: U(0),
      weapon: U(0),
      charge: U(0)
    })
    this.surface = new T.Mesh(
      def.geometry,
      new T.ShaderMaterial({
        uniforms,
        vertexShader:
          body +
          `
        void main(){
          vec4 wp=skin();
          gl_Position=projectionMatrix*viewMatrix*wp;
        }`,
        fragmentShader: armor
      })
    )
    this.shadow = new T.Mesh(
      def.geometry,
      new T.ShaderMaterial({
        uniforms,
        depthTest: false,
        depthWrite: false,
        side: T.DoubleSide,
        vertexShader:
          body +
          `
        varying float height;
        void main(){
          vec4 p=skin();
          height=p.y;
          gl_Position=vec4((p.xz+vec2(.43,-.34)*p.y)/14.,0.,1.);
        }`,
        fragmentShader: `
        varying float height;
        uniform float fade;
        void main(){
          gl_FragColor=vec4(vec3((1.-fade)*(1.-smoothstep(.032,5.,height))),1.);
        }`
      })
    )
    this.surface.frustumCulled = this.shadow.frustumCulled = false
    scene.add(this.surface)
    shadows.add(this.shadow)
    this.trains = Array.from({ length: this.boss ? 3 : 4 }, (_, i) => new Train(scene, i, this.boss, uniforms))
  }
  pose(state, p, traceOnly = false) {
    const { boss, yaw, bend, twist, roll, hip, step, stance, reach, raise, recoil, leap, brace } = p
    const { a, wheel, cut } = state
    const s = this.size,
      { upper, lower, origins } = this.def
    const M = this.palette
    const put = (name, pt, q, scale = one) => M[name].compose(pt, q, scale)
    const localWorld = new T.Matrix4().compose(p.p, identity, V(s, s, s))
    const world = (v) => v.clone().applyMatrix4(localWorld)
    const pelvis = V(0, hip, 0)
    const pelvisQ = rotation(0, yaw + twist * 0.266, roll * 0.185)
    const chestQ = rotation(-bend, yaw + twist, roll)
    const headQ = rotation(-bend * 0.53 + p.look, yaw + twist * 0.48, roll * 0.61)
    const facing = V(-Math.sin(yaw), 0, -Math.cos(yaw)),
      right = V(Math.cos(yaw), 0, -Math.sin(yaw))
    const spineTo = (k, v) =>
      V(...origins[k])
        .sub(V(0, 1, 0))
        .add(v || V())
        .applyQuaternion(chestQ)
        .add(pelvis)
    const head = spineTo('head')
    put('hips', pelvis, pelvisQ)
    put('spine', pelvis, chestQ)
    put('head', head, headQ)
    this.head = world(head)
    this.center = world(V(0, 0.39, 0).applyQuaternion(chestQ).add(pelvis))
    const neck = V(0, 0.635, 0.072).applyQuaternion(chestQ).add(pelvis)
    this.neck = world(neck)
    this.hip = world(pelvis)

    for (const side of [-1, 1]) {
      const suffix = side > 0 ? 'R' : 'L'
      const start = V(origins['thigh' + suffix][0], 0, 0)
        .applyQuaternion(pelvisQ)
        .add(pelvis)
      const lead = side > 0
      const end = right
        .clone()
        .multiplyScalar((boss ? 0.32 : 0.225) * side)
        .addScaledVector(facing, (stance * side - step) * (1 - leap * 0.32))
      end.y = 0.091 + (lead ? p.footLift : 0) + leap * (lead ? 0.381 : 0.167)
      const knee = solve(start, end, facing.clone().addScaledVector(right, 0.437 * side), 0.455, 0.455)
      const bootQ = rotation(-leap * 0.71, yaw - side * (lead ? 0.15 : 0.757), 0)
      const shinUp = knee.clone().sub(end).normalize()
      const thighUp = start.clone().sub(knee).normalize()
      const back = facing
        .clone()
        .negate()
        .addScaledVector(right, -side * 0.28)
      put('thigh' + suffix, start, axes(thighUp, back))
      put('shin' + suffix, knee, axes(shinUp, back))
      put('foot' + suffix, end, bootQ)
    }
    const shoulder = spineTo('armR')
    const aim = p.aim.clone().normalize()
    const grip = shoulder.clone()
    if (boss) {
      grip.addScaledVector(facing, 0.354 - recoil * 0.21).addScaledVector(right, 0.205 + recoil * 0.189)
      grip.y += -0.528 + recoil * 0.34
      aim
        .addScaledVector(yUp, 0.49 * recoil - 0.08 + 0.06 * Math.sin(a * 3.1))
        .addScaledVector(right, recoil * 0.38)
        .normalize()
    } else {
      grip.addScaledVector(right, 0.071).addScaledVector(facing, 0.194)
      grip.y -= 0.422
      const active = shoulder
        .clone()
        .addScaledVector(aim, 0.388)
        .addScaledVector(facing, 0.209)
        .addScaledVector(right, -0.028)
      active.y = hip + 0.457 + raise + clamp(aim.y * 0.19, -0.125, 0.115)
      if (state.cut) active.y += 0.086
      active.y += 0.182 * gate(a, 3.195, 3.315, 3.81, 3.989)
      if (brace > 0) {
        const twoHand = V(0, hip + 0.486 + raise, 0)
          .addScaledVector(facing, 0.496)
          .addScaledVector(right, 0.011)
        active.lerp(twoHand, brace)
      }
      grip.lerp(active, clamp(reach))
      grip.addScaledVector(facing, -0.41 * p.handBack)
      grip.y += 0.062 * p.handBack
    }
    for (const side of [1, -1]) {
      const suffix = side > 0 ? 'R' : 'L'
      const shoulder = spineTo('arm' + suffix)
      const end = shoulder.clone()
      if (side === 1) end.copy(grip)
      else {
        end.addScaledVector(right, -0.189 - recoil * 0.218)
        end.addScaledVector(facing, (boss ? 0.276 : 0.371) - reach * 0.815 - recoil * 0.509 + p.handBack * 0.22)
        end.y += (boss ? -0.476 : -0.348) + recoil * 0.421 + 0.181 * reach
        if (brace) end.lerp(grip.clone().addScaledVector(aim, -0.217), brace)
      }
      const pole = right
        .clone()
        .multiplyScalar(side * 0.695)
        .addScaledVector(facing, -0.514)
        .addScaledVector(down, 0.793)
      const elbow = solve(shoulder, end, pole, upper, lower)
      const handQ = axes(elbow.clone().sub(end).normalize(), side === 1 ? aim : facing)
      put('arm' + suffix, shoulder, axes(shoulder.clone().sub(elbow).normalize(), facing.clone().negate()))
      put('fore' + suffix, elbow, handQ)
      put('hand' + suffix, end, handQ)
      if (side === 1) grip.copy(end).add(V(0, -0.071, 0).applyQuaternion(handQ))
    }
    const handle = world(grip)
    // Constrain the striking edge after solving both arms.
    if (!boss && cut) {
      const to = attackOrigin(cut.h).sub(handle)
      to.y += 0.056
      turnTo(aim, to, 1 - smooth(0.002, 0.063, Math.abs(cut.d)))
    }
    // Prevent the resting blade from tunnelling under the stone.
    if (!wheel) {
      aim.y = Math.max(aim.y, -(handle.y - 0.034) / ((boss ? 1.84 : 2.08) * s))
      aim.normalize()
    }
    const guide = right.clone().multiplyScalar(0.64).addScaledVector(yUp, 0.47)
    const bladeQ = axes(aim, guide)
    const anchor = state.second ? EYE : FAULT
    const pin = boss ? 0 : state.second ? gate(a, 11.049, 11.16, 13.94, 14.153) : gate(a, 8.381, 8.4, 8.95, 9.33)
    if (pin > 0) {
      const to = anchor.clone().sub(handle).normalize()
      const q = axes(to, guide)
      q.multiply(rotation(0, 0, Math.atan2(0.136, 2.08)))
      bladeQ.slerp(q, pin)
      const scale = 1 + pin * (handle.distanceTo(anchor) / (s * Math.hypot(0.136, 2.08)) - 1)
      put('weapon', grip, bladeQ, V(scale, scale, scale))
    } else put('weapon', grip, bladeQ)
    for (const m of this.joints) m.premultiply(localWorld)
    if (!boss && wheel) {
      const heading = arcDir(wheel.angle, wheel.tilt)
      const orientation = axes(heading, V(0, -Math.cos(wheel.tilt), Math.sin(wheel.tilt)))
      const pos = handle.lerp(wheel.p, wheel.flight)
      bladeQ.slerp(orientation, wheel.flight)
      const size = s + (1 - s) * wheel.flight
      M.weapon.compose(pos, bladeQ, V(size, size, size))
    }
    this.grip = V().setFromMatrixPosition(M.weapon)
    this.tip = V(0.136, boss ? 1.84 : 2.08, 0).applyMatrix4(M.weapon)
    if (traceOnly) return
    const uniforms = this.uniforms
    uniforms.contact.value = p.hurt
    uniforms.scorch.value = p.hit
    uniforms.fade.value = p.dissolve
    uniforms.weapon.value = p.weaponLight
    uniforms.charge.value = p.energy
    this.surface.visible = this.shadow.visible = p.dissolve < 0.999
    for (const train of this.trains) train.pose(p, state, this)
  }
}

// Narrow split scarf and hanging coat panels, driven by pose and phase rather than
// accumulated simulation. Seeking to a frame restores the same folds.
class Train {
  constructor(scene, index, boss, uniforms) {
    this.i = index
    this.scarf = !boss && index < 2
    this.boss = boss
    const g = new T.BufferGeometry()
    this.coords = new T.BufferAttribute(new Float32Array(3 * 2 * 22), 3).setUsage(T.DynamicDrawUsage)
    g.setAttribute('position', this.coords)
    const uv = [],
      idx = []
    for (let i = 0; i < 22; i++) {
      const k = i * 2
      uv.push(0, i / 21, 1, i / 21)
      if (i < 21) idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    const cloth = new T.ShaderMaterial({
      uniforms: { ...uniforms, silk: U(new T.Color(this.scarf ? 0xae2117 : boss ? 0x4c2030 : 0x202c44)) },
      side: T.DoubleSide,
      vertexShader: `
        varying vec2 st;
        varying vec3 pos;
        void main(){ st=uv; pos=position; gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.); }`,
      fragmentShader: `
        varying vec2 st;
        varying vec3 pos;
        uniform vec3 silk;
        uniform float scorch;
        uniform float charge;
        void main(){
          vec3 N=normalize(cross(dFdx(pos),dFdy(pos)));
          float edge=1.-smoothstep(.02,.057,min(st.x,1.-st.x));
          vec3 c=mix(silk,vec3(.53,.277,.061),edge*.73);
          c*=.35+.6*abs(N.y)+.18*sin(st.x*8.);
          gl_FragColor=vec4(c+scorch*vec3(.32,.13,.025)+charge*vec3(.166,.119,.31),1.);
        }`
    })
    this.mesh = new T.Mesh(g, cloth)
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
  }
  pose(p, state, rig) {
    const { i, scarf, boss } = this
    this.mesh.visible = p.dissolve < 0.47
    if (!this.mesh.visible) return
    const { a } = state,
      side = i % 2 === 0 ? 1 : -1
    let anchor = (scarf ? rig.neck : rig.hip).clone()
    const len = scarf ? (i === 1 ? 0.974 : 1.396) : boss ? 0.87 : 0.679
    const width = scarf ? 0.057 : boss ? 0.162 : 0.12
    const wind = p.trail + 0.6 * p.leap + 0.44 * p.hit
    const phase = a * 10 + i * 5.2
    const sway = boss ? 0.68 * (i - 1) : 0.23 * side
    for (let j = 0; j < 22; j++) {
      const u = j / 21,
        loose = u * u
      const theta = p.yaw + sway + p.twist * (0.87 - u * 0.814) + u * Math.sin(phase * 0.74 - u * 4) * 0.42
      const f = scarf ? 0.704 + wind * 0.25 : 0.27 + wind * 0.37
      const x = Math.sin(theta),
        z = Math.cos(theta)
      const c = anchor.clone()
      const dr = scarf ? 0 : 0.163
      c.x += x * (dr + len * u * f) + z * dr * side * 0.83
      c.z += z * (dr + len * u * f) - x * dr * side * 0.83
      c.y += len * u * (scarf ? -0.33 + wind * 0.277 : -0.91 + wind * 0.27)
      c.y += Math.sin(phase - u * 7) * u * 0.127 + loose * 0.076
      c.y = Math.max(0.047, c.y)
      const angle = scarf ? 1.184 + 0.87 * Math.sin(phase * 0.53 - 5 * u) : 0.129 * Math.sin(phase - u * 3)
      const w = width * (1 - 0.69 * loose + 0.103 * Math.cos(u * 16))
      for (let k = 0; k < 2; k++) {
        const d = w * (k === 0 ? -1 : 1)
        this.coords.setXYZ(
          j * 2 + k,
          c.x + z * d * Math.cos(angle),
          c.y + d * Math.sin(angle),
          c.z - x * d * Math.cos(angle)
        )
      }
    }
    this.coords.needsUpdate = true
  }
}
