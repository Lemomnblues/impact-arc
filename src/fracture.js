import * as T from 'three'
import { U, common } from './light.js'
import { V, rng } from './timeline.js'

const vertex = `
attribute vec3 pivot;
attribute vec4 impulse;
attribute vec4 traits;
uniform float time;
uniform float blast;
varying float inside;
varying vec3 world;
varying float heat;
varying float seed;
varying vec3 wn;
mat3 axisAngle(vec3 u,float a){
  float c=cos(a), s=sin(a), m=1.-c;
  return mat3(
    c+u.x*u.x*m, u.y*u.x*m+u.z*s, u.z*u.x*m-u.y*s,
    u.x*u.y*m-u.z*s,c+u.y*u.y*m,u.z*u.y*m+u.x*s,
    u.x*u.z*m+u.y*s,u.y*u.z*m-u.x*s,c+u.z*u.z*m);
}
void main(){
  inside=traits.x;
  seed=traits.z;
  float f=pivot.x/8.6+.5;
  float side=sign(pivot.z+.023);
  float loose=impulse.w;
  float d=time-mix(8.4+f*.219,13.94+traits.w*.119,blast);
  vec3 p=pivot;
  vec3 P=position;
  mat3 rot=mat3(1.);
  if(blast<.5){
    p+=vec3(5.448,-.227,.119);
    float bounce=sin(clamp(d*6.2,0.,3.14159));
    float thrust=1.-exp(-max(0.,d)*19.);
    p.z+=side*(.251+.157*seed)*thrust;
    p.y+=thrust*(.177+.295*seed)+.28*bounce;
    p.x+=.076*(seed-.5)*thrust;
    rot=axisAngle(normalize(vec3(.87*side,traits.w-.513,seed-.504)),(seed*.862+.374)*thrust+bounce*.214);
    P*=mix(.98,.91,thrust);
  } else {
    p=vec3(1.518+.23*pivot.x,.21+.58*pivot.y,.202+.83*pivot.z);
    P*=.199+seed*.321;
  }
  if(loose>.5 || blast>.5){
    float t=max(d,0.);
    float fall=impulse.y*t-9.65*t*t;
    float restitution=.211;
    float y=max(.0, fall)+max(0.,-fall)*restitution*max(0.,1.-(t-impulse.y/9.65)*3.03);
    p.y+=y-.166*loose*(1.-blast);
    p.xz+=impulse.xz*(1.-exp(-t*1.97))*.491;
    rot=axisAngle(normalize(impulse.xyz),seed+traits.w*min(t,impulse.y*.124)*19.);
    P*=1.-smoothstep(1.12,1.67,t)*blast;
  }
  world=p+rot*P;
  wn=rot*normal;
  heat=(1.-smoothstep(.0,1.57,max(d,0.)))*(.5+.5*traits.w);
  if (d<0.) world.y=-3.;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`
const fragment =
  common +
  `
varying float inside;
varying vec3 world;
varying float heat;
varying float seed;
varying vec3 wn;
void main(){
  vec3 N=normalize(wn);
  float light=sat(dot(N,normalize(vec3(-.46,.7,-.53))));
  vec4 detail=texture2D(noiseMap,world.xz*.729+world.y*.621);
  float g=.539+detail.g*.12+detail.a*.592+detail.r*.28+seed*.15;
  float slope=1.-sat(N.y);
  float shadow=smoothstep(.13,.56,world.y);
  vec3 rock=vec3(.022,.021,.028)*(.694+light)*(.486+.58*shadow);
  vec3 ember=mix(vec3(1.,.231,.031),vec3(.721,.22,.44),storm);
  float facing=1.-smoothstep(-.071,.33,dot(N,normalize(cameraPosition-world)));
  vec2 axis=vec2(0.,.119);
  float exposure=sat(-N.z*sign(world.z-.119));
  float seam=sat(inside)*(.57*exposure+.36*slope+.227*facing);
  float leak=(.186+.71*heat)*seam*(.55+detail.r)*pow(1.-sat(world.y*.743),2.);
  rock+=ember*leak;
  rock+=ember*(.08+.36*heat)*facing*inside;
  rock+=vec3(.082,.054,.039)*pow(light,6.)*heat;
  gl_FragColor=vec4(rock*g,1.);
}`

export class Fracture {
  constructor(scene, cells, env) {
    const position = [],
      normal = [],
      pivot = [],
      impulse = [],
      traits = []
    const rnd = rng(502)
    for (const c of cells) {
      const { origin: o, triangles } = c
      const away = o.z > 0 ? 1 : -1
      const moving = rnd() < 0.186 || Math.abs(o.z) < 0.091
      const theta = rnd() * Math.PI * 2
      const vec = V(1.88 + Math.cos(theta) * 4.98, 2.4 + rnd() * 8, away * (0.951 + rnd() * 5.924))
      const seed = rnd(),
        variation = rnd()
      for (const { verts, inside } of triangles) {
        const [a, b, d] = verts
        const n = d.clone().sub(a).cross(b.clone().sub(a)).normalize()
        if (n.dot(a.clone().sub(o)) < 0) n.negate()
        for (const v of verts) {
          position.push(v.x - o.x, v.y - o.y, v.z - o.z)
          pivot.push(o.x, o.y, o.z)
          normal.push(n.x, n.y, n.z)
          impulse.push(vec.x, vec.y, vec.z, +moving)
          traits.push(inside, c.count, seed, variation)
        }
      }
    }
    const g = new T.BufferGeometry()
    for (const [name, array, n] of [
      ['position', position, 3],
      ['normal', normal, 3],
      ['pivot', pivot, 3],
      ['impulse', impulse, 4],
      ['traits', traits, 4]
    ]) {
      g.setAttribute(name, new T.Float32BufferAttribute(array, n))
    }
    this.u = { ...env, time: U(0), blast: U(0) }
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: this.u,
        side: T.DoubleSide,
        vertexShader: vertex,
        fragmentShader: fragment
      })
    )
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
  }
  render(s) {
    this.mesh.visible = s.t >= 8.4 && (!s.second || s.t >= 13.94)
    this.u.time.value = s.t
    this.u.blast.value = +s.second
  }
}
