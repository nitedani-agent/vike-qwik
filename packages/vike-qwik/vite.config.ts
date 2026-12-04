// Builds lib/: the components and hooks, through Qwik's optimizer in library mode
import { qwikVite } from '@qwik.dev/core/optimizer'
import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    outDir: 'lib',
    emptyOutDir: false,
    target: 'es2022',
    minify: false,
    lib: {
      entry: {
        index: 'src/qwik/index.ts',
        VikeQwikRoot: 'src/qwik/VikeQwikRoot.tsx',
        context: 'src/qwik/context.ts',
        clientCommit: 'src/qwik/clientCommit.ts',
        requestContextStorage: 'src/qwik/requestContextStorage.ts',
        usePageContext: 'src/qwik/usePageContext.ts',
        useData: 'src/qwik/useData.ts',
        useConfig: 'src/qwik/useConfig.ts',
        Config: 'src/qwik/Config.tsx',
        Head: 'src/qwik/Head.tsx',
        ClientOnly: 'src/qwik/ClientOnly.tsx',
        server: 'src/qwik/server.ts',
      },
      formats: ['es'],
      // The .qwik.mjs extension makes the app's Qwik optimizer transform them
      fileName: (_format, entryName) => `${entryName}.qwik.mjs`,
    },
    rolldownOptions: {
      output: { preserveModules: true, preserveModulesRoot: 'src' },
      external: [/^@qwik\.dev\//, /^vike(\/|$)/, /^vike-qwik\//, /^node:/],
    },
  },
  plugins: [qwikVite()],
})
