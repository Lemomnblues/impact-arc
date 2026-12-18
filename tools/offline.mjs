// Build a single file with the same shaders, rigs, controls and fallback as Pages.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { strict as assert } from 'node:assert'

const read = (path) => readFileSync('docs/' + path)
const url = (path, mime) => `data:${mime};base64,${read(path).toString('base64')}`
const inline = {
  'duel.bin': 'application/octet-stream',
  'impact.bin': 'application/octet-stream',
  'strike.mp3': 'audio/mpeg',
  'cover.jpg': 'image/jpeg',
  'impact.mp4': 'video/mp4'
}
const blobs = Object.entries(inline).map(
  ([file, type]) =>
    `<script id="packed-${file}" type="application/octet-stream">${url('assets/' + file, type)}</script>`
)
const notices = ['Ma-Shan-Zheng-OFL.txt', 'sfx-kit-CC0.txt', 'three-LICENSE.txt']
  .map((name) => read('assets/' + name).toString())
  .join('\n')
const html = read('index.html')
  .toString()
  .replace(/<meta property="og:.*?>/g, '')
  .replace(/<link rel="preload".*?>/g, '')
  .replace(/<script type="module"[^>]*src="([^"]+)"><\/script>/g, (_, path) => {
    const code = read(path)
      .toString()
      .replace(/<\/script/gi, '<\\/script')
    return `<script type="module">${code}</script>`
  })
  .replace(/<link rel="stylesheet"[^>]*href="([^"]+)">/g, (_, path) => `<style>${read(path)}</style>`)
  .replaceAll('./icon.svg', url('icon.svg', 'image/svg+xml'))
  .replaceAll('./assets/mark.svg', url('assets/mark.svg', 'image/svg+xml'))
  .replace(/<noscript>.+?<\/noscript>/, '<noscript>请开启 JavaScript 后重新打开离线页面。</noscript>')
  .replace(
    '</body>',
    () => blobs.join('\n') + `\n<script type="text/plain" id="notices">${notices}</script></body>`
  )
assert.ok(
  !html.includes('src="./assets/') && !html.includes('href="./assets/'),
  'Offline file still refers to external assets'
)
mkdirSync('preview', { recursive: true })
writeFileSync('preview/破势.html', html)
console.log('Offline build saved to preview/破势.html')
