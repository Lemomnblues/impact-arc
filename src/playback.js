import { duration, clamp } from './timeline.js'
import { mediaURL } from './media.js'

// When sound is on, the audio device is the clock. A late animation frame skips
// directly to its matching pose. No batch of timers can drift into the next loop.
export class Playback {
  constructor(video = null) {
    this.video = video
    this.playing = false
    this.rate = 1
    this.loop = true
    this.sound = false
    this.buffer = null
    this.start = 0
    this.epoch = 0
    this.serial = 0
    if (video) video.loop = true
  }
  clock() {
    return this.sound && this.device ? this.device.currentTime : performance.now() / 1000
  }
  get time() {
    if (this.video) return clamp(this.video.currentTime, 0, duration)
    const t = this.start + (this.playing ? (this.clock() - this.epoch) * this.rate : 0)
    return t > duration && this.loop && this.playing ? t % duration : clamp(t, 0, duration)
  }
  get finished() {
    return this.playing && !this.loop && (this.video ? this.video.ended : this.time >= duration)
  }
  stopSource() {
    if (!this.source) return
    const node = this.source
    const at = this.device.currentTime
    this.gain.gain.cancelScheduledValues(at)
    this.gain.gain.setTargetAtTime(0, at, 0.003)
    node.stop(at + 0.023)
    this.source = null
  }
  sync(position) {
    this.stopSource()
    this.start = clamp(position, 0, duration)
    this.epoch = this.clock()
    if (!this.sound || !this.playing || !this.buffer || this.video) return
    const ctx = this.device
    const source = (this.source = ctx.createBufferSource())
    const gain = (this.gain = ctx.createGain())
    source.buffer = this.buffer
    source.loop = this.loop
    source.loopStart = 0
    source.loopEnd = Math.min(this.buffer.duration, duration)
    source.playbackRate.value = this.rate
    source.connect(gain)
    gain.connect(ctx.destination)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
    }
    gain.gain.setValueAtTime(0, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(0.95, ctx.currentTime + 0.008)
    source.start(0, Math.min(this.start, this.buffer.duration - 0.001))
  }
  play(at = this.time) {
    this.playing = true
    if (this.sound && this.device && this.device.state !== 'running') this.device.resume().catch(() => {})
    if (at >= duration - 0.001) at = 0
    if (this.video) {
      if (Math.abs(this.video.currentTime - at) > 0.003) this.video.currentTime = at
      this.video.play().catch((err) => {
        if (err.name !== 'AbortError') this.playing = false
      })
    } else this.sync(at)
  }
  pause() {
    const position = this.time
    this.playing = false
    if (this.video) this.video.pause()
    else this.sync(position)
  }
  seek(at) {
    if (this.video) this.video.currentTime = at
    else this.sync(at)
  }
  setRate(rate) {
    const at = this.time
    this.rate = rate
    if (this.video) this.video.playbackRate = rate
    else this.sync(at)
  }
  setLoop(loop) {
    const at = this.time
    this.loop = loop
    if (this.video) this.video.loop = loop
    else this.sync(at)
  }
  async setSound(on) {
    const id = ++this.serial
    if (this.video) {
      this.video.muted = !on
      this.sound = on
      return
    }
    if (on) {
      this.device ||= new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' })
      const resume = this.device.resume()
      if (!this.buffer) {
        const response = await fetch(mediaURL('strike.mp3'))
        if (!response.ok) throw Error('missing SFX mix')
        this.buffer = await this.device.decodeAudioData(await response.arrayBuffer())
      }
      await resume
      if (id !== this.serial) return
    }
    const at = this.time
    this.sound = on
    this.sync(at)
  }
}
