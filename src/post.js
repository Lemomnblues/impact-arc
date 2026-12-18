import * as T from 'three'
import { U } from './light.js'
import { decay, gate, smooth } from './timeline.js'

const vertex = `
varying vec2 st;
void main(){
  st=position.xy*.5+.5;
  gl_Position=vec4(position.xy,0.,1.);
}`
// A dual-filter HDR pyramid avoids multi-pass Gaussian blur at full resolution.
const down = `
uniform sampler2D source;
uniform vec2 pixel;
uniform float extractBright;
varying vec2 st;
void main(){
  vec2 v=pixel*.76;
  vec3 c=texture2D(source,st).rgb*4.;
  c+=texture2D(source,st+v).rgb;
  c+=texture2D(source,st-v).rgb;
  c+=texture2D(source,st+vec2(-v.x,v.y)).rgb;
  c+=texture2D(source,st+vec2(v.x,-v.y)).rgb;
  c*=.125;
  float brightness=max(c.r,max(c.g,c.b));
  c*=mix(1.,smoothstep(.152,.682,brightness),extractBright);
  gl_FragColor=vec4(min(c,vec3(17.)),1.);
}`
const up = `
uniform sampler2D source;
uniform vec2 pixel;
varying vec2 st;
void main(){
  vec2 d=pixel*.876;
  vec3 c=texture2D(source,st+vec2(d.x,0.)).rgb;
  c+=texture2D(source,st-vec2(d.x,0.)).rgb;
  c+=texture2D(source,st-vec2(0.,d.y)).rgb;
  c+=texture2D(source,st+vec2(0.,d.y)).rgb;
  c+=texture2D(source,st+d*.619).rgb;
  c+=texture2D(source,st-d*.619).rgb;
  c+=texture2D(source,st+vec2(-d.x,d.y)*.619).rgb;
  c+=texture2D(source,st+vec2(d.x,-d.y)*.619).rgb;
  gl_FragColor=vec4(c*.113,1.);
}`
const grade = `
uniform sampler2D beauty;
uniform sampler2D glow;
uniform vec2 focus;
uniform vec3 pulse;
uniform vec2 metric;
uniform float zoom;
uniform float split;
uniform vec3 flash;
uniform float vig;
uniform float exposure;
uniform float seed;
varying vec2 st;
vec3 toDisplay(vec3 x) {
  // Soft shoulder without bleaching saturated gold into grey.
  vec3 a=max(x,vec3(0.));
  a*=.24+.76*smoothstep(0.,.017,a);
  vec3 y=1.-exp(-a*1.09);
  return pow(y,vec3(.469));
}
void main() {
  vec2 p=st-focus;
  vec2 offset=p*zoom*(.29+length(p));
  vec2 aberration=split*p*(.4+length(p));
  // Refract the image through the travelling pressure wave. Keep its front
  // circular at any aspect ratio and leave the fixed interface unaffected.
  vec2 uv=st;
  if(pulse.y>.0){
    float r=length(p*metric);
    float z=(r-pulse.x)*pulse.z;
    float d=pulse.y*z*exp(-z*z*1.77);
    uv-=p*(d/(.003+r));
  }
  vec3 c=texture2D(beauty,uv).rgb;
  if(zoom>.00027){
    for (int i=1;i<6;i++) {
      float z=(float(i)+.28*fract(dot(gl_FragCoord.xy,vec2(.124,.678))))*.16;
      c+=texture2D(beauty,uv-z*offset).rgb;
    }
    c/=6.;
    c.r=mix(c.r,texture2D(beauty,uv+aberration).r,.417);
    c.b=mix(c.b,texture2D(beauty,uv-aberration).b,.46);
  }
  vec3 bloom=texture2D(glow,uv).rgb;
  c+=bloom*.252;
  vec2 side=st-.5;
  float f=1.-smoothstep(.11,.79,length(side)*1.051);
  c+=flash*(.21+exp(-dot(p,p)*9.01)*1.76);
  c*=mix(1.-vig,1.,f);
  c=toDisplay(c*exposure);
  float noise=fract(52.982*fract(dot(gl_FragCoord.xy+seed,vec2(.06711056,.00583715))))-.5;
  c+=noise*.011;
  gl_FragColor=vec4(c,1.);
}`

function buffer(type, scene = false, aa = 0) {
  return new T.WebGLRenderTarget(2, 2, {
    type,
    samples: scene ? aa : 0,
    depthBuffer: scene,
    stencilBuffer: false,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter
  })
}
export class Post {
  constructor(renderer, quality = 1) {
    this.r = renderer
    const type = renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType
    this.full = buffer(type, true, quality >= 1 ? Math.min(4, renderer.capabilities.maxSamples) : 0)
    this.chain = Array.from({ length: 5 }, () => buffer(type))
    this.eye = new T.Camera()
    this.passScene = new T.Scene()
    this.geo = new T.BufferGeometry()
    this.geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    this.filter = { source: U(null), pixel: U(new T.Vector2()), extractBright: U(0) }
    this.color = {
      beauty: U(this.full.texture),
      glow: U(this.chain[0].texture),
      focus: U(new T.Vector2()),
      metric: U(new T.Vector2()),
      pulse: U(new T.Vector3()),
      zoom: U(0),
      split: U(0),
      flash: U(new T.Vector3()),
      vig: U(0.62),
      exposure: U(1),
      seed: U(0)
    }
    const make = (fragmentShader, uniforms, add = false) =>
      new T.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
        blending: add ? T.AdditiveBlending : T.NoBlending,
        transparent: add
      })
    this.down = make(down, this.filter)
    this.up = make(up, this.filter, true)
    this.out = make(grade, this.color)
    this.tri = new T.Mesh(this.geo, this.down)
    this.tri.frustumCulled = false
    this.passScene.add(this.tri)
    renderer.autoClear = false
  }
  resize(w, h) {
    this.full.setSize(w, h)
    this.color.metric.value.set(w / Math.min(w, h), h / Math.min(w, h))
    for (const rt of this.chain) {
      w = Math.max(1, w >> 1)
      h = Math.max(1, h >> 1)
      rt.setSize(w, h)
    }
  }
  pass(material, src, target) {
    this.filter.source.value = src.texture
    this.filter.pixel.value.set(1 / src.width, 1 / src.height)
    this.tri.material = material
    this.r.setRenderTarget(target)
    this.r.render(this.passScene, this.eye)
  }
  render(scene, camera, s, calm) {
    const r = this.r
    r.setRenderTarget(this.full)
    r.clear()
    r.render(scene, camera)
    const levels = this.chain
    for (let i = 0; i < levels.length; i++) {
      this.filter.extractBright.value = +(i === 0)
      this.pass(this.down, i === 0 ? this.full : levels[i - 1], levels[i])
    }
    for (let i = levels.length - 1; i > 0; i--) this.pass(this.up, levels[i], levels[i - 1])
    const { t, age, second, kick, swish, screenFocus, h } = s
    const u = this.color
    const power = calm ? 0 : 1
    const focus = swish > 0.01 ? 0.5 : screenFocus.x * 0.5 + 0.5
    u.focus.value.set(focus, swish > 0.01 ? 0.5 : screenFocus.y * 0.5 + 0.5)
    u.zoom.value = (0.033 * kick + 0.133 * swish + gate(t, 13.698, 13.869, 13.913, 13.951) * 0.117) * power
    u.split.value = (0.007 * kick + 0.024 * swish) * power
    const push = Math.max(0.13, s.strength - 0.661)
    const force = push * gate(age, 0.021, 0.088, 0.131, 0.401) * power
    u.pulse.value.set(0.024 + (1 - Math.exp(-age * 6.2)) * (0.302 + 0.287 * push), 0.019 * force, 20 - push * 4)
    u.seed.value = Math.floor(t * 48) * 0.33
    const attack = decay(age, 31) * s.strength
    const heavy = h?.action === 'nova' ? 0.923 : h?.action === 'slam' ? 0.254 : 0.041
    const energy = attack * heavy * (calm ? 0.1 : 1)
    if (second) u.flash.value.set(0.719, 0.641, 1).multiplyScalar(energy)
    else u.flash.value.set(1, 0.424, 0.116).multiplyScalar(energy)
    u.vig.value = (second ? 0.812 : 0.713) + 0.061 * kick * power
    const prehit = gate(t, 8.23, 8.352, 8.37, 8.4) + gate(t, 13.68, 13.889, 13.906, 13.94)
    const brake = gate(-s.toHit, -0.045, -0.032, -0.014, -0.001)
    u.exposure.value =
      (1 - 0.296 * prehit * power - 0.097 * brake * power) *
      (1 - 0.609 * smooth(15.22, 15.4, t)) *
      (0.53 + 0.47 * smooth(0, 0.154, t))
    this.pass(this.out, this.full, null)
  }
}
