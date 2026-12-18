import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  // One entry is shared by Pages and the self-contained file. Its compressed
  // transfer size is about 165 kB including Three.js and all shaders.
  build: { outDir: 'docs', target: 'es2022', modulePreload: false, chunkSizeWarningLimit: 630 }
})
