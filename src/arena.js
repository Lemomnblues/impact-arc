import * as T from 'three'
import { U, common } from './light.js'
import { smooth, gate, EYE } from './timeline.js'

const floorVertex = `
varying vec3 world;
void main(){
  vec4 wp=modelMatrix*vec4(position,1.);
  world=wp.xyz;
  gl_Position=projectionMatrix*viewMatrix*wp;
}`

const floorFragment =
  common +
  `
varying vec3 world;
uniform sampler2D shadowMapStage;
uniform vec3 runner;
uniform vec3 warden;
uniform vec2 target;
uniform float stormRadius;
uniform float pulse;
float span(float a, float b, float c, float d) {
  return smoothstep(a,b,now)*(1.-smoothstep(c,d,now));
}
float scar(vec2 p,float radius,float start,float life,float seed) {
  float angle=atan(p.y,p.x);
  float h=n2(vec2(sin(angle),cos(angle))*.64+seed*.113);
  float dist=abs(length(p)-radius+.011*sin(13.*angle)+.034*(h-.5));
  float flow=fract(angle/6.283+seed);
  float cover=smoothstep(-.012,.021,(now-start)*4.1-flow);
  float w=fwidth(dist)+.008;
  float line=1.-smoothstep(.0,.005+w*.986,dist);
  float heat=pow(max(0.,1.-(now-start)/life),1.57);
  return cover*(line*1.13+exp(-dist*28.)*.112)*sat(.11+1.25*heat)*smoothstep(.36,.726,h)*heat;
}
float streak(vec2 p,float off,float start,float back){
  float s=(p.x+3.14)/7.47;
  float h=n2(vec2(p.x*.241,off*1.54));
  float d=abs(p.y-off+.028*sin(s*3.56)+.037*h);
  float phase=back>.5 ? 1.-s : s;
  float opened=smoothstep(0.,.04,(now-start)*3.8-phase);
  float w=.01+fwidth(d)*1.14;
  return opened*step(0.,s)*step(s,1.)*(1.-smoothstep(start+.69,start+3.32,now))*
         ((1.-smoothstep(.002,w,d))*2.49+.146*exp(-d*19.))*smoothstep(.236,.664,h);
}
void main(){
  vec2 p=world.xz;
  vec3 V=normalize(cameraPosition-world);
  vec2 nearCell=p*.935+vec2(.16,.38);
  vec2 cell=floor(nearCell);
  vec2 f=fract(nearCell);
  vec2 edge=min(f,1.-f);
  float tile=hash21(cell);
  vec4 rock=texture2D(noiseMap,p*.133+tile*.051);
  vec4 fine=texture2D(noiseMap,p*1.014);
  vec4 smudge=texture2D(noiseMap,p*.043);
  float da=min(edge.x,edge.y);
  float seam=(1.-smoothstep(.0,.006+fwidth(da)*.864,da))*.658;
  float chip=fine.r*.0046+rock.a*.0019;
  float bevel=1.-smoothstep(.004,.017+chip,da);
  vec2 bevelN=sign(f-.5)*vec2(step(edge.x,edge.y),step(edge.y,edge.x))*bevel;
  vec3 N=normalize(vec3(.26*bevelN.x+(fine.r-.5)*.154+(rock.a-.5)*.044,.99,
                        .26*bevelN.y+(fine.a-.5)*.134+(rock.g-.5)*.031));
  float grain=.273+tile*.212+rock.r*.601+smudge.a*.41+fine.a*.163+(fine.b-.5)*.12;
  float polish=.52+rock.a*.51+tile*.17;
  vec3 stone=mix(vec3(.0146,.0144,.0211),vec3(.0125,.011,.0136),storm);
  float distanceFade=smoothstep(5.4,20.,length(p-target));
  float farFade=smoothstep(12.,23.,distance(cameraPosition,world));
  float farWall=1.-storm*.699*farFade;
  float side=.53+.47*smoothstep(-4.,6.,-p.x);
  vec3 c=stone*grain*(.942+N.y*.14+side*.135);
  c*=.437+.719*smudge.r+.309*(1.-smoothstep(.1,6.9,length(p-target)));
  c+=vec3(.0041,.0054,.0078)*pow(sat(dot(N,normalize(vec3(-.46,.691,-.43)))),2.)*polish;
  c+=vec3(.013,.015,.019)*sat(dot(bevelN,vec2(-.42,.66)))*(.8+.4*rock.g);
  vec3 glow=vec3(0.);
  for (int i=0;i<5;i++) {
    vec3 dir=lampPos[i]-world;
    float d=dot(dir,dir);
    vec3 L=dir*inversesqrt(d+.001);
    float spec=pow(sat(dot(normalize(V+L),N)),24.+polish*36.);
    float scatter=pow(sat(dot(normalize(V+L),N)),5.);
    glow+=lampColor[i]*(.25*sat(dot(L,N))+.088+.086*scatter+.87*spec*polish)/(.46+d*1.189);
  }
  c+=glow*grain;
  c*=1.-.641*seam;
  c+=vec3(.011,.011,.012)*min(1.,bevel*2.)*(1.-seam)*(.1+.83*rock.r);
  c*=1.-.28*smoothstep(2.,11.,length(p-target));
  c+=glow*(.35*bevel*(1.-seam));
  // A projected silhouette plus small contact occlusion grounds the feet.
  vec2 sh=p/28.+.5;
  float shadow=texture2D(shadowMapStage,sh).r*.32;
  vec2 tap=vec2(.00156,.000431);
  shadow+=.17*(texture2D(shadowMapStage,sh+tap).r+texture2D(shadowMapStage,sh-tap).r+
                texture2D(shadowMapStage,sh+tap.yx*vec2(-1.,1.)).r+texture2D(shadowMapStage,sh-tap.yx*vec2(-1.,1.)).r);
  float ao=exp(-length(p-runner.xz)*3.49)*exp(-max(0.,runner.y)*1.9)+exp(-length(p-warden.xz)*2.37)*exp(-max(0.,warden.y)*1.87);
  c*=1.-sat(shadow*.75+ao*.77);
  c*=1.-.63*distanceFade;
  c*=farWall;
  if (storm<.5) {
    float ring=scar(p-vec2(-1.52,-.13),3.03,.492,4.77,.04);
    ring+=scar(p-vec2(-.594,.14),3.366,1.45,3.24,.39);
    ring+=scar(p-vec2(-.675,.04),4.93,6.814,2.73,.77);
    float groove=streak(p,.35,4.42,0.)+streak(p,.51,5.587,1.);
    c+=vec3(1.,.317,.041)*(ring+groove);
    vec2 q=p-vec2(1.144,.126);
    float along=q.x/8.33;
    float d=abs(q.y+.18*(fine.g-.5)+.586*(rock.a-.5));
    float w=.349+.484*rock.g;
    float age=now-8.397-max(0.,along)*.224;
    float hit=step(0.,age)*smoothstep(-.025,.01,along)*(1.-smoothstep(.892,1.09,along));
    float split=hit*(1.-smoothstep(w*.21,w*1.46,d));
    float ripple=hit*exp(-abs(d-3.75*age)*11.)*exp(-4.*max(0.,age));
    c=mix(c,vec3(.003,.002,.002),split);
    c+=vec3(2.34,.659,.121)*(split*pow(rock.r+.22,2.)*(.286+2.129*exp(-max(0.,age)*3.31))+ripple);
    c+=vec3(1.,.324,.101)*exp(-d*2.6)*hit*.193;
  } else {
    vec2 q=p-vec2(1.55,.12);
    vec2 r=q/max(.002,length(q));
    float age=now-11.16;
    float feed=span(11.152,11.242,13.791,13.94);
    float z=n2(r*.445+now*.134);
    float spin=n2(r*1.573-now*.28);
    float d=length(q)-stormRadius;
    float w=d+(z-.5)*.5+(spin-.5)*.136;
    float pool=(1.-smoothstep(-.117,.116,w))*.19;
    float ray=n2(r*.993-rock.a*.1+now*.32);
    vec3 light=vec3(.374,.274,1.);
    float fire=exp(-abs(w)*5.94);
    float filaments=smoothstep(.42,.79,spin)*exp(-abs(w)*63.);
    c+=feed*light*(.163*fire+filaments*5.+pool*pow(ray+.1,3.)*(.33+1.78*fire));
    c+=span(11.133,11.16,11.354,11.991)*light*
       exp(-abs(length(q)-age*10.+z*.318)*7.71)*1.52;
    c+=light*exp(-length(q)*2.912)*pulse;
    vec2 end=q-vec2(1.97,-.777);
    float D=abs(length(end)-1.79+(fine.g-.5)*.116);
    float arc=smoothstep(-.51,1.43,end.y)*(1.-smoothstep(.61,1.4,end.x));
    c+=vec3(2.63,.412,.132)*arc*span(14.,14.34,14.72,15.74)*(.172*exp(-D*1.52)+
        (1.67*fine.r+rock.g)*exp(-D*(12.+32.*rock.a)));
  }
  gl_FragColor=vec4(c,1.);
}`

export function radius(t) {
  if (t < 11.16) return 0
  const up = smooth(11.16, 11.59, t)
  return up * (4.362 - 1.376 * smooth(11.66, 13.1, t) - 2.986 * smooth(13.1, 13.837, t))
}

export class Arena {
  constructor(scene, shadowTarget, shared) {
    this.u = {
      ...shared,
      shadowMapStage: U(shadowTarget.texture),
      runner: U(new T.Vector3()),
      warden: U(new T.Vector3()),
      target: U(new T.Vector2()),
      stormRadius: U(0),
      pulse: U(0)
    }
    this.floor = new T.Mesh(
      new T.PlaneGeometry(150, 150),
      new T.ShaderMaterial({
        uniforms: this.u,
        vertexShader: floorVertex,
        fragmentShader: floorFragment
      })
    )
    this.floor.rotation.x = -Math.PI / 2
    scene.add(this.floor)
  }
  update(s) {
    const { u } = this
    u.runner.value.copy(s.hero.p)
    u.warden.value.copy(s.boss.p)
    u.warden.value.y += s.boss.dissolve * 3
    u.target.value.set(s.second ? EYE.x : (s.hero.p.x + s.boss.p.x) * 0.5, 0)
    u.stormRadius.value = radius(s.t)
    u.pulse.value = gate(s.t, 11.136, 11.19, 14.02, 14.62)
  }
}
