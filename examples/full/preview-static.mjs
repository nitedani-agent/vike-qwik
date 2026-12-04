// A static host of dist/client: prerender.noExtraDir writes /about as about.html, which it serves for /about
import { preview } from 'vite'

const server = await preview({
  configFile: false,
  appType: 'mpa',
  build: { outDir: 'dist/client' },
  preview: { port: 3000, strictPort: true },
})
server.printUrls()
