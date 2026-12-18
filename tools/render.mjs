// Deterministic off-screen export. Frame time is chosen by the sequence, never
// by the capture speed. Requires local Chrome and FFmpeg with libx264.
import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { duration } from '../src/timeline.js'

const fps = 60,
  frames = Math.round(duration * fps)
const w = 1920,
  h = 1080
const master = 'preview/破势.mp4'
const fallback = 'public/assets/impact.mp4'
const work = '.checks/export'
for (const dir of [work, 'preview', 'public/assets']) mkdirSync(dir, { recursive: true })
const output = (crf, bitrate, file) => [
  '-c:v',
  'libx264',
  '-preset',
  'fast',
  '-crf',
  String(crf),
  '-pix_fmt',
  'yuv420p',
  '-g',
  '60',
  '-colorspace',
  'bt709',
  '-color_primaries',
  'bt709',
  '-color_trc',
  'bt709',
  '-c:a',
  'aac',
  '-b:a',
  bitrate,
  '-ar',
  '48000',
  '-t',
  String(duration),
  '-map_metadata',
  '-1',
  '-movflags',
  '+faststart',
  file
]
const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, open: false }
})
let browser, encoder
try {
  await server.listen()
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
  const page = await browser.newPage({
    viewport: { width: w, height: h },
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference'
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await page.goto(server.resolvedUrls.local[0] + '?pause&clean')
  await page.waitForFunction(() => document.body.dataset.ready)
  if (await page.evaluate(() => !window.__stage)) throw Error('WebGL 2 required for export')
  const cover = await page.evaluate(
    ({ w, h }) => {
      const r = window.__stage
      r.resize(w, h, true)
      r.draw(2.193)
      return document.querySelector('#view').toDataURL('image/jpeg', 0.92).split(',')[1]
    },
    { w, h }
  )
  writeFileSync(work + '/cover.jpg', Buffer.from(cover, 'base64'))
  const scale = 'in_range=full:out_range=tv:out_color_matrix=bt709:flags=lanczos'
  encoder = spawn(
    process.env.FFMPEG || 'ffmpeg',
    [
      '-nostdin',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-framerate',
      String(fps),
      '-c:v',
      'png',
      '-i',
      'pipe:0',
      '-i',
      'public/assets/strike.mp3',
      '-filter_complex',
      `[0:v]split=2[a][b];[a]scale=1920:1080:${scale},format=yuv420p[hd];[b]scale=1280:720:${scale},format=yuv420p[web]`,
      '-map',
      '[hd]',
      '-map',
      '1:a:0',
      ...output(15, '224k', work + '/master.mp4'),
      '-map',
      '[web]',
      '-map',
      '1:a:0',
      ...output(21, '192k', work + '/compat.mp4')
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] }
  )
  encoder.on('error', (error) => errors.push(error.message))
  encoder.stdin.on('error', (error) => errors.push(error.message))
  const done = once(encoder, 'close')
  const t0 = Date.now()
  for (let i = 0; i < frames; i++) {
    if (errors.length) throw Error(errors.join('\n'))
    const base64 = await page.evaluate((t) => {
      window.__stage.draw(t)
      return document.querySelector('#view').toDataURL('image/png').split(',')[1]
    }, i / fps)
    if (encoder.stdin.destroyed || encoder.exitCode !== null) throw Error('FFmpeg exited early')
    if (!encoder.stdin.write(Buffer.from(base64, 'base64'))) await once(encoder.stdin, 'drain')
    if (i % 60 === 0) console.log(`${i}/${frames}  ${Math.round((Date.now() - t0) / 1000)} s`)
  }
  encoder.stdin.end()
  const [code] = await done
  if (code !== 0 || errors.length) throw Error('Export failed ' + code + ' ' + errors.join('\n'))
  renameSync(work + '/master.mp4', master)
  renameSync(work + '/compat.mp4', fallback)
  renameSync(work + '/cover.jpg', 'public/assets/cover.jpg')
  console.log('Rendered', frames, 'frames at', fps, 'fps. Wrote', master, 'and', fallback)
} finally {
  if (encoder && encoder.exitCode === null) encoder.kill()
  await browser?.close()
  await server.close()
}
