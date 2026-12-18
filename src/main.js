import { duration, chapterOf, chapters, hits, clamp, smooth, mix } from './timeline.js'
import { Playback } from './playback.js'
import { mediaURL } from './media.js'
import { loadAssets } from './assets.js'
import { Stage } from './stage.js'

const $ = (id) => document.getElementById(id)
const root = document.documentElement
const view = $('view'),
  video = $('fallback'),
  seek = $('seek'),
  bar = seek.parentElement
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const params = new URLSearchParams(location.search)
const icons = ['cut', 'thrust', 'wheel', 'sweep', 'slam', 'storm']
const alpha = (el, on) => el.setAttribute('aria-pressed', String(on))
const expand = (button, on) => $(button).setAttribute('aria-expanded', String(on))
const nameButton = (el, label, key) => {
  el.title = label + ' (' + key + ')'
  el.setAttribute('aria-label', label)
}
const icon = (el, id) => el.querySelector('use').setAttribute('href', '#i-' + id)
const fmt = (t) => t.toFixed(1).padStart(4, '0')
const prettyRate = (rate) => rate + '×'
const stamp = (t) => fmt(t) + ' 秒'
const speedOptions = [0.25, 0.5, 0.75, 1, 1.5]
let stage,
  clock,
  clean = false,
  dirty = true,
  wasHidden = false,
  renewCamera = false
let lastChapter = -1,
  lastFrame = -1,
  toastTimer,
  playState,
  hideTimer,
  orbitStart
let keyboardFocus = false,
  clicked = false,
  scrubbing = false,
  resumeAfterScrub = false
let warmed = 0,
  lag = 0

function toast(label, ms = 1250) {
  clearTimeout(toastTimer)
  $('toast').textContent = label
  $('toast').classList.add('on')
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), ms)
}
function closeMenus() {
  $('rates').hidden = $('panel').hidden = true
  expand('settings', false)
  expand('speed', false)
}
function toggleMenu(menu, button) {
  const opening = $(menu).hidden
  closeMenus()
  $(menu).hidden = !opening
  expand(button, opening)
}
function showCleanButton() {
  clearTimeout(hideTimer)
  $('show').classList.remove('idle')
  if (clean) hideTimer = setTimeout(() => $('show').classList.add('idle'), 1650)
}
function toggleUI(on) {
  clean = on
  closeMenus()
  $('show').hidden = !on
  $('bottom').inert = $('top').inert = on
  root.classList.toggle('clean', on)
  showCleanButton()
}
function updateTime(t) {
  const n = chapterOf(t)
  if (lastChapter !== n) {
    for (const [i, el] of [...$('skills').children].entries()) el.setAttribute('aria-current', String(i === n))
    for (const [i, el] of [...$('marks').children].entries()) el.classList.toggle('on', i < n)
    root.dataset.element = n === 5 ? 'storm' : 'gold'
    lastChapter = n
  }
  if (!scrubbing) seek.value = t.toFixed(3)
  bar.style.setProperty('--pct', (100 * t) / duration + '%')
  const timeLabel = fmt(t)
  if (timeLabel !== $('elapsed').textContent) {
    $('elapsed').textContent = timeLabel
    seek.setAttribute('aria-valuetext', chapters[n][1] + '，' + stamp(t))
  }
  if (playState !== clock.playing) {
    playState = clock.playing
    icon($('play'), playState ? 'pause' : 'play')
    nameButton($('play'), playState ? '暂停' : '播放', '空格')
  }
}
function playOrPause() {
  closeMenus()
  if (clock.playing) clock.pause()
  else clock.play()
  updateTime(clock.time)
}
function replay(t) {
  closeMenus()
  if (t === 0 && stage && !$('resetCamera').hidden) resetOrbit()
  clock.play(t)
  updateTime(t)
  dirty = true
}
function inspect(t) {
  clock.pause()
  clock.seek(clamp(t, 0, duration))
  dirty = true
  updateTime(clock.time)
}
function hitStep(sign) {
  const list = hits.map((h) => h.time + Math.min(0.047, h.hold * 0.79))
  const next =
    sign > 0
      ? (list.find((t) => t > clock.time + 0.006) ?? list[0])
      : (list.findLast((t) => t < clock.time - 0.006) ?? list.at(-1))
  inspect(next)
}
async function toggleSound() {
  const button = $('sound')
  if (button.disabled) return
  button.disabled = true
  try {
    await clock.setSound(!clock.sound)
    const on = clock.sound
    alpha(button, on)
    icon(button, on ? 'sound' : 'muted')
    button.querySelector('span').textContent = on ? '音效已开' : '开启音效'
    nameButton(button, on ? '关闭音效' : '开启音效', 'M')
  } catch (error) {
    toast('音效加载失败，请重试')
    console.warn(error)
  } finally {
    button.disabled = false
  }
}
function setRate(rate) {
  clock.setRate(rate)
  $('speed').querySelector('span').textContent = prettyRate(rate)
  $('speed').setAttribute('aria-label', '播放速度 ' + prettyRate(rate))
  for (const el of $('rates').children) alpha(el, Number(el.dataset.rate) === rate)
  closeMenus()
}

function setFullState() {
  const on = !!(document.fullscreenElement || document.webkitFullscreenElement)
  icon($('full'), on ? 'exit' : 'full')
  nameButton($('full'), on ? '退出全屏' : '全屏', 'F')
  resize()
}
async function fullscreen() {
  closeMenus()
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      await (document.exitFullscreen || document.webkitExitFullscreen).call(document)
    } else if (root.requestFullscreen || root.webkitRequestFullscreen) {
      await (root.requestFullscreen || root.webkitRequestFullscreen).call(root)
    } else if (clock.video?.webkitEnterFullscreen) clock.video.webkitEnterFullscreen()
    else toggleUI(!clean)
  } catch {
    toggleUI(!clean)
  }
}
function resetOrbit() {
  if (!stage) return
  orbitStart = { ...stage.orbit, at: performance.now() }
  renewCamera = true
  $('resetCamera').hidden = true
}
function adjustOrbit(az, el, zoom) {
  renewCamera = false
  stage.orbit = { az, el: clamp(el, -0.302, 0.845), zoom: clamp(zoom, 0.54, 1.82) }
  $('resetCamera').hidden = false
  dirty = true
}
function resize() {
  stage?.resize()
  dirty = true
  lag = warmed = 0
}
function attachSceneEvents(surface) {
  const pointers = new Map()
  let init,
    dragged = false
  function metrics() {
    const [p, q] = [...pointers.values()]
    const dx = q ? q.x - p.x : 0,
      dy = q ? q.y - p.y : 0
    return { x: p.x + dx / 2, y: p.y + dy / 2, r: Math.max(1, Math.hypot(dx, dy)) }
  }
  function begin() {
    init = { ...metrics(), ...stage?.orbit }
  }
  surface.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    clicked = !$('panel').hidden || !$('rates').hidden
    if (pointers.size === 0) dragged = false
    surface.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.size > 1) dragged = true
    begin()
  })
  surface.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const { x, y, r } = metrics()
    const dx = x - init.x,
      dy = y - init.y
    if (Math.hypot(dx, dy) > 5) dragged = true
    if (!stage || !dragged) return
    adjustOrbit(init.az - dx * 0.0057, init.el + dy * 0.0039, (init.zoom * init.r) / r)
  })
  const end = (e) => {
    if (!pointers.delete(e.pointerId)) return
    if (pointers.size) begin()
    else if (!dragged && e.type === 'pointerup' && !clicked) {
      if (clean && e.pointerType === 'touch' && $('show').classList.contains('idle')) {
        showCleanButton()
      } else playOrPause()
    }
    showCleanButton()
  }
  surface.addEventListener('pointerup', end)
  surface.addEventListener('pointercancel', end)
  surface.addEventListener('lostpointercapture', end)
  if (stage)
    surface.addEventListener(
      'wheel',
      (e) => {
        if (!stage || e.ctrlKey || e.metaKey) return
        e.preventDefault()
        const { az, el, zoom } = stage.orbit
        adjustOrbit(az, el, zoom * Math.exp(clamp(e.deltaY, -120, 120) * 0.00156))
      },
      { passive: false }
    )
}

function setup() {
  for (const [i, [t, label]] of chapters.entries()) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'skill'
    button.dataset.short = ['连斩', '贯穿', '飞刃', '横扫', '裂地', '天雷'][i]
    button.innerHTML = `<svg aria-hidden="true"><use href="#i-${icons[i]}"/></svg><span>${label}</span>`
    nameButton(button, label, String(i + 1))
    button.addEventListener('click', () => replay(t))
    $('skills').append(button)
    if (i > 0) {
      const mark = document.createElement('i')
      mark.style.left = (100 * t) / duration + '%'
      $('marks').append(mark)
    }
  }
  for (const rate of speedOptions) {
    const button = document.createElement('button')
    button.type = 'button'
    button.innerHTML = prettyRate(rate) + '<svg aria-hidden="true"><use href="#i-check"/></svg>'
    button.dataset.rate = rate
    button.addEventListener('click', () => {
      setRate(rate)
      $('speed').focus({ preventScroll: true })
    })
    $('rates').append(button)
  }
  setRate(1)
  alpha($('calm'), reduced)
  $('play').onclick = playOrPause
  $('restart').onclick = () => replay(0)
  $('speed').onclick = () => toggleMenu('rates', 'speed')
  $('settings').onclick = () => toggleMenu('panel', 'settings')
  $('repeat').onclick = () => {
    clock.setLoop(!clock.loop)
    alpha($('repeat'), clock.loop)
  }
  $('calm').onclick = () => {
    if (!stage) return
    stage.calm = !stage.calm
    alpha($('calm'), stage.calm)
    dirty = true
  }
  $('full').onclick = fullscreen
  $('sound').onclick = toggleSound
  $('resetCamera').onclick = resetOrbit
  $('hide').onclick = () => toggleUI(true)
  $('show').onclick = () => toggleUI(false)
  if (!root.requestFullscreen && !root.webkitRequestFullscreen && !clock.video?.webkitEnterFullscreen)
    $('full').hidden = true
  document.addEventListener('pointerdown', (e) => {
    keyboardFocus = false
    if (!e.target.closest('.pop, #settings, #speed')) closeMenus()
  })
  document.addEventListener('focusin', (e) => {
    if (e.target.closest('#panel,#rates,#settings,#speed')) return
    if (e.target !== view && e.target !== video) closeMenus()
  })
  document.addEventListener('pointermove', () => {
    if (clean) showCleanButton()
  })
  document.addEventListener('fullscreenchange', setFullState)
  document.addEventListener('webkitfullscreenchange', setFullState)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      wasHidden = clock.playing
      if (wasHidden) clock.pause()
    } else {
      if (wasHidden) clock.play()
      wasHidden = false
      dirty = true
    }
  })
  window.addEventListener('resize', resize)
  seek.max = duration
  seek.addEventListener('pointerdown', (e) => {
    scrubbing = true
    resumeAfterScrub = clock.playing
    clock.pause()
    seek.setPointerCapture(e.pointerId)
  })
  function endScrub() {
    if (!scrubbing) return
    scrubbing = false
    if (resumeAfterScrub) clock.play()
    resumeAfterScrub = false
    $('tip').hidden = true
  }
  for (const event of ['pointerup', 'lostpointercapture', 'pointercancel']) seek.addEventListener(event, endScrub)
  seek.addEventListener('input', () => {
    clock.seek(Number(seek.value))
    dirty = true
    updateTime(Number(seek.value))
  })
  function showTip(e) {
    const rect = bar.getBoundingClientRect()
    const offset = clamp(e.clientX - rect.left, 0, rect.width)
    const t = (duration * offset) / rect.width
    $('tip').textContent = chapters[chapterOf(t)][1] + '  ·  ' + fmt(t) + 's'
    $('tip').style.left = clamp(offset, 62, rect.width - 62) + 'px'
    $('tip').hidden = false
  }
  seek.addEventListener('pointermove', showTip)
  seek.addEventListener('pointerleave', () => {
    $('tip').hidden = true
  })
  attachSceneEvents(clock.video || view)

  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return
    if (e.key === 'Tab') keyboardFocus = true
    if (e.target === seek) {
      if (['Home', 'End', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault()
        if (e.key === 'Home' || e.key === 'End') inspect(e.key === 'Home' ? 0 : duration)
        else inspect(clock.time + (e.key === 'ArrowUp' ? 1 : -1) / 30)
        return
      }
    }
    if (e.key === 'Escape') {
      if (clean) toggleUI(false)
      else closeMenus()
      return
    }
    const k = e.key.toLowerCase()
    if (k === ' ' && keyboardFocus && e.target.matches('button') && e.target !== $('play')) return
    if (e.repeat && ![',', '.'].includes(k)) {
      if (k === ' ') e.preventDefault()
      return
    }
    const actions = {
      ' ': playOrPause,
      k: playOrPause,
      m: toggleSound,
      h: () => toggleUI(!clean),
      f: fullscreen,
      r: resetOrbit,
      0: () => replay(0),
      arrowleft: () => hitStep(-1),
      arrowright: () => hitStep(1),
      ',': () => inspect(clock.time - 1 / 30),
      '.': () => inspect(clock.time + 1 / 30)
    }
    if (/^[1-6]$/.test(k)) replay(chapters[Number(k) - 1][0])
    else if (Object.hasOwn(actions, k)) actions[k]()
    else return
    e.preventDefault()
  })
}

function animation(ms) {
  if (renewCamera) {
    const k = smooth(orbitStart.at, orbitStart.at + (reduced ? 1 : 430), ms)
    const o = stage.orbit
    o.az = mix(orbitStart.az, Math.round(orbitStart.az / (2 * Math.PI)) * (2 * Math.PI), k)
    o.el = mix(orbitStart.el, 0, k)
    o.zoom = mix(orbitStart.zoom, 1, k)
    if (k >= 1) {
      renewCamera = false
      o.az = 0
    }
    dirty = true
  }
  if (clock.finished) clock.pause()
  if (!document.hidden && (dirty || clock.playing || playState !== clock.playing)) {
    const t = clock.time
    stage?.draw(t)
    updateTime(t)
    dirty = false
    if (stage && clock.playing && lastFrame > 0) {
      const frameMs = ms - lastFrame
      // Step down the internal resolution under sustained pressure. CSS layout
      // and the audio clock stay unchanged.
      if (frameMs < 120) {
        lag += frameMs
        if (++warmed === 110) {
          if (lag / warmed > 26 && stage.pixelBudget > 730000) {
            stage.pixelBudget = Math.max(
              730000,
              Math.min(stage.pixelBudget, stage.post.full.width * stage.post.full.height) * 0.68
            )
            stage.resize()
            dirty = true
          }
          lag = warmed = 0
        }
      }
    }
    lastFrame = ms
  }
  requestAnimationFrame(animation)
}

async function boot() {
  try {
    if (!params.has('video') && 'WebGL2RenderingContext' in window) {
      const context = view.getContext('webgl2', {
        alpha: false,
        antialias: false,
        powerPreference: 'high-performance'
      })
      if (!context) throw Error('WebGL 2 is disabled')
      const assets = await loadAssets()
      stage = new Stage(view, assets, context)
      stage.calm = reduced
      stage.draw(8.542)
      stage.draw(12.31)
      stage.draw(1.818)
      clock = new Playback()
    }
  } catch (error) {
    console.warn('WebGL unavailable, using the rendered performance.', error)
    stage = null
  }
  if (!stage) {
    view.hidden = true
    video.hidden = false
    root.classList.add('fallback')
    $('compat').hidden = false
    video.poster = mediaURL('cover.jpg')
    video.src = mediaURL('impact.mp4')
    video.preload = 'auto'
    await new Promise((resolve, reject) => {
      video.addEventListener('loadedmetadata', resolve, { once: true })
      video.addEventListener('error', reject, { once: true })
      video.load()
    })
    clock = new Playback(video)
  }
  setup()
  const start = Number(params.get('t'))
  const paused = params.has('pause') || reduced
  const t = clamp(params.has('t') && Number.isFinite(start) ? start : paused ? 1.818 : 0, 0, duration)
  if (params.has('clean')) toggleUI(true)
  if (!paused && !document.hidden) clock.play(t)
  else {
    wasHidden = !paused
    clock.seek(t)
  }
  stage?.draw(t)
  updateTime(t)
  $('boot').classList.add('out')
  setTimeout(() => ($('boot').hidden = true), 451)
  requestAnimationFrame(animation)
  if (stage) {
    // Browsers normally recover a lost GPU context on their own. If the GPU
    // stays unavailable, keep the current playhead in the compatibility player.
    let lossTimer
    view.addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      clearTimeout(lossTimer)
      lossTimer = setTimeout(() => {
        const url = new URL(location.href)
        url.searchParams.set('video', '')
        url.searchParams.set('t', clock.time.toFixed(3))
        if (clock.playing) url.searchParams.delete('pause')
        else url.searchParams.set('pause', '')
        location.replace(url)
      }, 1800)
    })
    view.addEventListener('webglcontextrestored', () => {
      clearTimeout(lossTimer)
      resize()
    })
  }
  if (import.meta.env.DEV) {
    window.__stage = stage
    window.__clock = clock
    window.ready = true
  }
  document.body.dataset.ready = stage ? 'webgl' : 'video'
}
boot().catch((error) => {
  console.error(error)
  $('boot').innerHTML = '<div class="load-mark"><p>场景加载失败，请检查网络连接</p><a href="">重新载入</a></div>'
})
