// Smoke-test either the built Pages directory, an actual deployment, or the
// self-contained file. No dev-only objects are required.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const offline = process.argv.includes('--offline')
let server,
  browser,
  address = process.env.TARGET_URL
if (offline) {
  assert.ok(existsSync('preview/破势.html'), 'Run npm run offline first')
  address = pathToFileURL(resolve('preview/破势.html')).href
}
const errors = []
const watch = (page) => {
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 500))
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url().slice(0, 190))
  })
  page.on('request', (r) => {
    const url = new URL(r.url())
    if (url.protocol.startsWith('http') && (offline || url.origin !== new URL(address).origin))
      errors.push('Unexpected network access ' + url.origin)
  })
}
async function open(page, params = '', mode = 'webgl') {
  await page.goto(address + params, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.body.dataset.ready && document.getElementById('boot').hidden, null, {
    timeout: 30000
  })
  assert.equal(await page.getAttribute('body', 'data-ready'), mode)
}
const position = (page) => page.locator('#seek').evaluate((el) => el.valueAsNumber)
const button = async (page, id, value) => {
  await page.waitForFunction(
    ([id, on]) => document.getElementById(id).getAttribute('aria-pressed') === String(on),
    [id, value]
  )
}
const playing = async (page, on) =>
  assert.equal(await page.getAttribute('#play', 'aria-label'), on ? '暂停' : '播放')
const close = (x, y, tolerance = 0.004) => assert.ok(Math.abs(x - y) < tolerance, `${x} versus ${y}`)
async function layout(p) {
  const faults = await p.evaluate(() => {
    const problems = []
    const rects = [...document.querySelectorAll('.hud button, #seek, .clock')]
      .filter((n) => n.offsetWidth && n.offsetHeight && !n.closest('.pop'))
      .map((el) => [el.id || el.textContent.trim(), el.getBoundingClientRect()])
    for (const [i, [name, r]] of rects.entries()) {
      if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5)
        problems.push(name + ' clipped')
      for (const [b, t] of rects.slice(i + 1)) {
        if (
          Math.min(t.right, r.right) - Math.max(t.left, r.left) > 1 &&
          Math.min(t.bottom, r.bottom) - Math.max(t.top, r.top) > 1
        )
          problems.push(name + ' overlaps ' + b)
      }
    }
    return problems
  })
  assert.deepEqual(faults, [], JSON.stringify(p.viewportSize()) + ' ' + faults.join(', '))
}

const channel = process.env.CHROME_CHANNEL || 'chrome'
try {
  if (!address) {
    server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false }, logLevel: 'error' })
    address = server.resolvedUrls.local[0]
  }
  console.log('Testing', offline ? 'offline HTML' : address)
  browser = await chromium.launch({ channel, headless: true })
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' })
  watch(p)
  const requests = new Set()
  p.on('request', (r) => {
    if (!r.url().startsWith('data:')) requests.add(new URL(r.url()).pathname.split('/').at(-1))
  })
  await open(p)
  await playing(p, true)
  assert.ok((await position(p)) > 0.1)
  await p.click('#play')
  await playing(p, false)
  assert.equal(await p.locator('.skill').count(), 6)
  assert.ok(!requests.has('impact.mp4') && !requests.has('strike.mp3'))
  if (!offline) assert.ok(requests.has('duel.bin') && requests.has('impact.bin'))
  await p.click('#sound')
  await button(p, 'sound', true)
  if (!offline) assert.ok(requests.has('strike.mp3'))
  await p.click('#speed')
  await p.click('[data-rate="0.25"]')
  assert.equal(await p.textContent('#speed span'), '0.25×')
  await p.keyboard.press('Space')
  await playing(p, true)
  await p.keyboard.press('Space')
  await playing(p, false)
  await p.click('#settings')
  await p.click('#calm')
  await button(p, 'calm', true)
  await p.click('#calm')
  await p.click('#repeat')
  await button(p, 'repeat', false)
  await p.keyboard.press('Escape')
  for (const [i, start] of [0, 2.73, 4.12, 6.34, 7.56, 10.2].entries()) {
    await p.locator('.skill').nth(i).click()
    await p.keyboard.press('Space')
    await playing(p, false)
    close(await position(p), start, 0.24)
    assert.equal(await p.locator('.skill').nth(i).getAttribute('aria-current'), 'true')
  }
  await p.keyboard.press('ArrowRight')
  close(await position(p), 11.207)
  await p.keyboard.press('Period')
  close(await position(p), 11.207 + 1 / 30)
  await p.keyboard.press('Comma')
  await p.keyboard.press('ArrowLeft')
  close(await position(p), 8.447)
  const bar = await p.locator('#seek').boundingBox()
  await p.mouse.move(bar.x + bar.width * 0.34, bar.y + bar.height / 2)
  await p.mouse.down()
  await p.mouse.move(bar.x + bar.width * 0.8, bar.y + bar.height / 2, { steps: 8 })
  await p.mouse.up()
  close(await position(p), 15.4 * 0.8, 0.031)
  await p.keyboard.press('ArrowRight')
  close(await position(p), 13.987)
  await p.keyboard.press('m')
  await button(p, 'sound', false)
  console.log('✓ autoplay, lazy audio, rate, chapter playback, hit stepping, frame stepping and scrubbing')

  const first = await p.screenshot()
  assert.ok(first.byteLength > 28000)
  await p.mouse.move(565, 346)
  await p.mouse.down()
  await p.mouse.move(765, 421, { steps: 9 })
  await p.mouse.up()
  assert.ok(await p.isVisible('#resetCamera'))
  await p.mouse.wheel(0, -100)
  const turned = await p.screenshot()
  assert.ok(!first.equals(turned))
  await p.click('#resetCamera')
  assert.ok(!(await p.isVisible('#resetCamera')))
  await p.click('#hide')
  assert.ok(await p.isVisible('#show'))
  await p.keyboard.press('h')
  assert.ok(!(await p.isVisible('#show')))
  if (await p.isVisible('#full')) {
    await p.click('#full')
    await p.waitForFunction(() => document.fullscreenElement)
    await p.click('#full')
    await p.waitForFunction(() => !document.fullscreenElement)
  }
  await p.click('#speed')
  await p.click('[data-rate="1.5"]')
  await p.locator('#seek').focus()
  await p.keyboard.press('End')
  await p.keyboard.press('Comma')
  await p.click('#play')
  await p.waitForFunction(() => document.getElementById('play').getAttribute('aria-label') === '播放')
  close(await position(p), 15.4)
  await p.click('#settings')
  await p.click('#repeat')
  await button(p, 'repeat', true)
  await p.keyboard.press('Escape')
  await p.keyboard.press('Comma')
  await p.keyboard.press('k')
  await p.waitForFunction(() => Number(document.getElementById('seek').value) < 6)
  await p.click('#play')
  await playing(p, false)
  await p.click('#restart')
  await p.keyboard.press('k')
  assert.ok((await position(p)) < 1)
  assert.ok(!requests.has('impact.mp4'))
  console.log('✓ orbit, zoom, camera reset, hidden interface, fullscreen, loop, end and restart')
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1280, 720],
    [1211, 768],
    [1080, 790],
    [1024, 768],
    [840, 390],
    [768, 1024],
    [731, 350],
    [667, 375],
    [600, 380],
    [480, 820],
    [390, 844],
    [360, 740],
    [320, 568]
  ]) {
    await p.setViewportSize({ width, height })
    await layout(p)
  }
  await p.close()
  const m = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce'
  })
  watch(m)
  await open(m, '?t=1.818')
  await playing(m, false)
  close(await position(m), 1.818)
  await m.tap('#settings')
  await button(m, 'calm', true)
  assert.ok(await m.isVisible('#touchHelp'))
  await m.tap('#settings')
  await m.tap('#sound')
  await button(m, 'sound', true)
  await m.locator('.skill').nth(4).tap()
  await m.tap('#view')
  await playing(m, false)
  assert.equal(await m.locator('.skill').nth(4).getAttribute('aria-current'), 'true')
  await layout(m)
  await m.close()
  console.log('✓ 15 viewport sizes, touch input, reduced motion and sound')
  const v = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  watch(v)
  await open(v, '?video&pause&t=8.64', 'video')
  await v.waitForFunction(() => {
    const v = document.getElementById('fallback')
    return v.readyState >= 2 && !v.seeking
  })
  close(await position(v), 8.64, 0.049)
  const props = await v
    .locator('#fallback')
    .evaluate((el) => [el.videoWidth, el.videoHeight, el.duration, el.muted])
  assert.deepEqual(props.slice(0, 2), [1280, 720])
  close(props[2], 15.4, 0.023)
  assert.ok(props[3])
  await v.click('#sound')
  await button(v, 'sound', true)
  assert.equal(await v.locator('#fallback').evaluate((el) => el.muted), false)
  await v.click('#play')
  await v.waitForFunction(() => document.getElementById('fallback').currentTime > 8.79)
  await v.click('#play')
  await playing(v, false)
  await v.close()
  await browser.close()
  browser = await chromium.launch({ channel, headless: true, args: ['--disable-webgl'] })
  const disabled = await browser.newPage({ viewport: { width: 800, height: 600 } })
  watch(disabled)
  await open(disabled, '?pause', 'video')
  assert.equal(await disabled.isVisible('#view'), false)
  assert.equal(await disabled.isVisible('#fallback'), true)
  assert.deepEqual(errors, [])
  console.log('✓ 720p fallback, audio, timeline and automatic playback selection without WebGL')
} finally {
  if (errors.length) console.error(errors.slice(0, 5))
  await browser?.close()
  await server?.close()
}
