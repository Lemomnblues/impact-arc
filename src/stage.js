import * as T from 'three'
import { Lightning } from './lightning.js'
import { Fracture } from './fracture.js'
import { Particles } from './particles.js'
import { Flux } from './flux.js'
import { Blades } from './blades.js'
import { sample } from './timeline.js'
import { lighting } from './light.js'
import { Arena } from './arena.js'
import { cameraPose } from './camera.js'
import { Post } from './post.js'
import { Fighter } from './fighter.js'
import { Edge } from './edge.js'

export class Stage {
  constructor(canvas, assets, context) {
    const mobile = matchMedia('(pointer: coarse)').matches
    const renderer = (this.renderer = new T.WebGLRenderer({
      canvas,
      context,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
      preserveDrawingBuffer: false
    }))
    this.scene = new T.Scene()
    this.shadows = new T.Scene()
    this.camera = new T.PerspectiveCamera(34, 1, 0.084, 130)
    this.shadowRT = new T.WebGLRenderTarget(mobile ? 512 : 1024, mobile ? 512 : 1024, { depthBuffer: false })
    this.light = lighting()
    const uniforms = this.light.uniforms
    this.actors = assets.rigs.map((def) => new Fighter(def, this.scene, this.shadows, uniforms))
    this.fx = new Flux(this.scene, uniforms, 7, 4600)
    this.front = new Flux(this.scene, uniforms, 10, 256, true)
    this.mist = new Flux(this.scene, uniforms, 3, 500)
    this.lightning = new Lightning(assets, this.fx, this.front, this.mist)
    this.particles = new Particles(this.fx, this.mist)
    this.fracture = new Fracture(this.scene, assets.cells, uniforms)
    this.blades = new Blades(this.scene, assets, uniforms, this.fx, this.front)
    this.edge = new Edge(this.scene, uniforms)
    this.arena = new Arena(this.scene, this.shadowRT, uniforms)
    this.post = new Post(renderer, mobile ? 0.7 : 1)
    this.orbit = { az: 0, el: 0, zoom: 1 }
    this.calm = false
    this.pixelBudget = mobile ? 1320000 : 2740000
    this.resize()
  }
  resize(w = innerWidth, h = innerHeight, forced = false) {
    w = Math.max(1, w)
    h = Math.max(1, h)
    const ratio = forced ? 1 : Math.min(devicePixelRatio, 2, Math.sqrt(this.pixelBudget / (w * h)))
    const ww = Math.round(w * ratio),
      hh = Math.round(h * ratio)
    this.camera.aspect = w / h
    this.renderer.setSize(ww, hh, false)
    this.post.resize(ww, hh)
  }
  draw(t) {
    const s = sample(t)
    const r = this.renderer
    cameraPose(s, this.camera, this.orbit, this.calm)
    this.light.update(s)
    this.edge.before(s, this.actors[0])
    this.actors[0].pose(s, s.hero)
    this.edge.after(this.actors[0])
    this.actors[1].pose(s, s.boss)
    this.arena.update(s)
    this.blades.render(s, this.actors[0])
    this.particles.render(s, this.actors[0])
    this.fracture.render(s)
    this.lightning.render(s, ...this.actors)
    this.mist.flush()
    this.fx.flush()
    this.front.flush()
    r.setRenderTarget(this.shadowRT)
    r.setClearColor(0x000000, 1)
    r.clear()
    r.render(this.shadows, this.camera)
    r.setClearColor(0x07070b)
    this.post.render(this.scene, this.camera, s, this.calm)
  }
}
