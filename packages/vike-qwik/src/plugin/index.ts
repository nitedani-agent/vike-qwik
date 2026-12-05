export { vikeQwikPlugins }

import type { Plugin } from 'vite'
import { clientOnly } from './clientOnly.js'
import { qwikBuild } from './qwikBuild.js'
import { routerBoot } from './routerBoot.js'
import { serverFns } from './serverFns.js'
import { views } from './views.js'

async function vikeQwikPlugins(): Promise<Plugin[]> {
  const [clientOnlyChildren, clientOnlyImports] = clientOnly()
  return [
    routerBoot(),
    clientOnlyChildren,
    ...(await qwikBuild()),
    clientOnlyImports,
    views(),
    serverFns(),
    {
      name: 'vike-qwik:bundle',
      // Its modules import virtual modules and Qwik's optimizer transforms them: they're bundled into the server build
      configEnvironment: (name, config) => (config.consumer === 'server' || name === 'ssr' ? { resolve: { noExternal: ['vike-qwik'] } } : undefined),
    },
  ]
}
