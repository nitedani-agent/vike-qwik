import { defineConfig } from 'vitest/config'

// Without it, Vitest would load vite.config.ts: the build of the package's Qwik modules
export default defineConfig({
  test: { include: ['src/**/*.spec.ts'] },
})
