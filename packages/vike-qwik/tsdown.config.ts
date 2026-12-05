import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: [
    'src/config.ts',
    // Build-time only: it reads files, the server never loads it
    'src/plugin/index.ts',
    'src/types.ts',
    'src/__internal/onRenderHtml.ts',
    'src/__internal/onRenderClient.ts',
    'src/__internal/middleware.ts',
    'src/__internal/onCreatePageContext.ssr.ts',
  ],
  format: ['esm'],
  // The Qwik components are lib/'s, built by Qwik's optimizer; the virtual modules are vike-qwik's Vite plugin's
  deps: { neverBundle: [/^vike-qwik\//, /^virtual:vike-qwik:/, /^@qwik\.dev\//, /^vike(\/|$)/, /^vite$/] },
  // The exports map resolves to dist/*.js
  fixedExtension: false,
  dts: { sourcemap: process.argv.slice(2).includes('--sourcemap') },
})
