import * as T from 'three'
import { common } from './light.js'
import { V } from './timeline.js'

// Write premultiplied light. An alpha of zero adds HDR light, positive alpha
// attenuates the background under smoke and the dark side of a blade.
export const transparent = {
  transparent: true,
  depthWrite: false,
  side: T.DoubleSide,
  forceSinglePass: true,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor
}
const vertex = `
attribute vec3 start;
attribute vec3 endPoint;
attribute vec4 ink;
attribute vec4 params;
varying vec2 st;
varying vec4 col;
varying float kind;
varying float variant;
varying float altitude;
void main(){
  st=position.xy;
  col=ink;
  kind=params.z;
  variant=params.w;
  vec4 a=viewMatrix*vec4(start,1.);
  vec4 b=viewMatrix*vec4(endPoint,1.);
  vec4 p;
  if(kind<4.5 || kind>9.5){
    vec2 d=normalize(b.xy/(.0001-b.z)-a.xy/(.0001-a.z)+vec2(.00000001));
    p=mix(a,b,position.x*.5+.5);
    p.xy+=vec2(-d.y,d.x)*position.y*params.x;
    if(kind>1.5&&kind<3.5) p.xy+=d*position.x*params.x*.43;
  } else {
    p=a;
    float co=cos(variant),si=sin(variant);
    p.xy+=mat2(co,si,-si,co)*(position.xy*params.xy);
  }
  altitude=dot(p.xyz,viewMatrix[1].xyz)+cameraPosition.y;
  gl_Position=projectionMatrix*p;
}`
const fragment =
  common +
  `
varying vec2 st;
varying vec4 col;
varying float kind;
varying float variant;
varying float altitude;
void main(){
  vec2 m=clamp(abs(st),0.,1.);
  float u=sat((st.x+1.)*.5);
  float d=length(st);
  float fade=0.;
  float cover=0.;
  vec3 color=col.rgb;
  if(kind<.5){
    // Narrow two-ended sparks with a hotter, shorter front.
    float line=max(.0,1.-m.y*(.86+.8*m.x*m.x));
    fade=pow(max(0.,1.-m.x),.36)*line*(.516+1.12*u);
  } else if (kind<1.5){
    float h=texture2D(noiseMap,vec2(u*.42,variant+st.y*.517+u*.058)).r;
    float y=m.y/(.056+.92*(1.-m.x*m.x));
    float filament=pow(max(0.,1.-y),4.);
    float edge=pow(max(0.,1.-y*1.7),1.56);
    float edgeGlow=pow(max(0.,1.-y),2.)*smoothstep(.277,.8,h);
    fade=(.743*edgeGlow+filament*1.67+edge*.94)*(1.-m.x);
    color=mix(color,vec3(1.,.79,.61)*length(color),filament*.47);
    cover=.77*(1.-smoothstep(0.,.88,y))*(1.-u)*col.a;
  } else if(kind<2.5) {
    // Lightning core and the cooler gaseous envelope.
    float y=m.y;
    float core=1.-smoothstep(.038,.286,y);
    fade=.16*exp(-y*3.5)+core*1.44;
    color=mix(color,vec3(length(color)*.828),core*.616);
  } else if(kind<3.5){
    float y=m.y;
    fade=(.092*exp(-y*4.)+pow(1.-y,6.5))*(1.-m.x*m.x);
  } else if(kind<4.5){
    // Turbulent energy streams along the direction of travel.
    vec2 p=vec2(u*.522,st.y*.672+variant);
    float h=n2(p-vec2(now*.63,0.));
    float h2=n2(p*vec2(2.,3.1)+h*.267+vec2(-now*.936,0.));
    float falloff=pow(max(0.,1.-m.x*m.x),.52);
    float y=abs(st.y+.49*(h-.5)) / max(.01,falloff);
    fade=pow(max(.0,1.-y),2.9)*falloff*max(.0,h2*2.3-.47);
    color=mix(color,vec3(length(color)*.846),pow(max(0.,1.-y),12.));
  } else if(kind<5.5) {
    fade=pow(max(0.,1.-d),3.)*.261+exp(-8.83*d);
  } else if(kind<6.5){
    float line=exp(-m.y*18.)*pow(max(0.,1.-m.x),2.38);
    fade=line+.36*exp(-m.y*4.9-7.*m.x)+.18*exp(-dot(st,st)*14.);
  } else if(kind<8.5){
    vec2 q=vec2(st.x,st.y)+vec2(variant*3.15,variant*.784);
    float h=n2(q*.613+vec2(.037,-.519)*now);
    vec4 n=texture2D(noiseMap,q*.485+vec2(-.1,-.216)*now+vec2(h*.286,-h*.357));
    float a=n.r*.673+n.a*.327;
    float r=d+(h-.5)*.368;
    if(kind<7.5){
      float f=sat((a-r*.678+.025)*1.68);
      float heat=sat(1.15*f+.15-st.y*.53);
      fade=pow(f,1.84)*(1.-smoothstep(.65,1.,d));
      color*=vec3(1.,.266+heat*.781,.08+heat*heat*.92);
    }else{
      float clouds=smoothstep(.00,.56,a-r*.566);
      fade=clouds*(1.-smoothstep(.463,1.,d));
    }
    fade*=smoothstep(-.03,.276,altitude);
    cover=col.a*fade;
  } else if (kind>9.5) {
    // The opaque, needle-shaped shadow beyond the contact flare makes the
    // cut read against the armour even when the hot centre is clipped.
    float taper=pow(max(.0,1.-m.x),.66);
    float f=n2(vec2(u*.54+variant,st.y*.705+variant));
    float w=m.y/max(.047,taper);
    cover=col.a*(1.-smoothstep(.024,.695,w))*smoothstep(.0,.132,1.-m.x);
    float front=1.-smoothstep(.37,.93,u+(f-.5)*.719);
    float hot=1.-smoothstep(.02,.46,w);
    fade=front*taper*(hot+.31*pow(max(0.,1.-w),.93));
    color=mix(color,vec3(length(color)*.84),hot*front*.518);
  } else {
    float core=pow(max(0.,1.-d),2.);
    fade=core+exp(-min(m.x,m.y)*14.)*core*.81;
  }
  gl_FragColor=vec4(clamp(color*fade,vec3(0.),vec3(16.)),sat(cover));
}`

export class Flux {
  constructor(scene, uniforms, order, capacity = 4500, front = false) {
    const geom = new T.InstancedBufferGeometry()
    geom.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    geom.setIndex([0, 1, 2, 0, 2, 3])
    const attr = (name, n) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(capacity * n), n).setUsage(T.DynamicDrawUsage)
      geom.setAttribute(name, a)
      return a
    }
    this.a = attr('start', 3)
    this.b = attr('endPoint', 3)
    this.c = attr('ink', 4)
    this.d = attr('params', 4)
    this.mesh = new T.Mesh(
      geom,
      new T.ShaderMaterial({
        ...transparent,
        depthTest: !front,
        uniforms,
        vertexShader: vertex,
        fragmentShader: fragment
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = order
    scene.add(this.mesh)
    this.count = 0
    this.capacity = capacity
  }
  add(a, b, w, h, kind, rot, c, gain, cover = 0) {
    if (gain < 0.0002 || w < 0.0001 || this.count >= this.capacity) return
    const i = this.count++
    this.a.setXYZ(i, a.x, a.y, a.z)
    this.b.setXYZ(i, b.x, b.y, b.z)
    this.c.setXYZW(i, c.x * gain, c.y * gain, c.z * gain, cover)
    this.d.setXYZW(i, w, h, kind, rot)
  }
  beam(a, b, w, c, gain, kind = 0, rot = 0, cover = 0) {
    this.add(a, b, w, 0, kind, rot, c, gain, cover)
  }
  card(p, w, h, c, gain, kind = 5, rotation = 0, cover = 0) {
    this.add(p, p, w, h, kind, rotation, c, gain, cover)
  }
  flare(p, size, color, power, aspect = 1, spin = 0) {
    if (power < 0.006) return
    const core = V(1, 0.851, 0.608)
    if (color.z > color.x) core.set(0.903, 0.778, 1)
    this.card(p, size * 1.72, size * 1.7, color, power * 0.561, 5)
    this.card(p, size * 0.533, size * 0.49, core, 4.5 * power, 5)
    this.card(p, size * 2.49 * aspect, size * 0.089, color, 1.48 * power, 6, spin)
    this.card(p, size * 0.627, size * 0.117, color, 0.71 * power, 6, 1.207 + spin)
  }
  flush() {
    const visible = this.count > 0
    this.mesh.visible = visible
    this.mesh.geometry.instanceCount = this.count
    if (visible)
      for (const a of [this.a, this.b, this.c, this.d]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, this.count * a.itemSize)
        a.needsUpdate = true
      }
    this.count = 0
  }
}
