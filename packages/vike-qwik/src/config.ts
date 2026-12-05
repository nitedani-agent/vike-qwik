import type { Config } from 'vike/types'
import { ssrEffect } from './integration/ssrEffect.js'
import { vikeQwikPlugins } from './plugin/index.js'
import './types/Config.js'
import './types/PageContext.js'

const vikeQwik: Config = {
  name: 'vike-qwik',
  require: { vike: '>=0.4.271' },

  onRenderHtml: 'import:vike-qwik/__internal/onRenderHtml:onRenderHtml',
  onRenderClient: 'import:vike-qwik/__internal/onRenderClient:onRenderClient',
  // .ssr: Vike runs it on the server without making client navigation fetch pageContext.json
  onCreatePageContext: 'import:vike-qwik/__internal/onCreatePageContext.ssr:onCreatePageContext',
  middleware: ['import:vike-qwik/__internal/middleware:cookiesMiddleware', 'import:vike-qwik/__internal/middleware:serverFunctionMiddleware'],
  passToClient: ['_configViaHook'],

  // A resumable page loads Vike's router on its first navigation, see routerBoot
  clientRouting: true,
  hydrationCanBeAborted: true,

  meta: {
    // The browser loads the components when the page first renders there, see virtual:vike-qwik:views
    Page: { env: { server: true } },
    Layout: { env: { server: true }, cumulative: true },
    Wrapper: { env: { server: true }, cumulative: true },
    ssr: { env: { config: true, server: true }, effect: ssrEffect },
    // Vike's client loads for Client Routing, or without SSR (see ssrEffect): else Qwik resumes the page by itself
    clientRouting: {
      env: { server: true, client: true, config: true },
      effect: ({ configValue }) => (configValue === true ? { clientHooks: true } : undefined),
    },
    // The browser's usePageContext() reads it from virtual:vike-qwik:views
    passToClient: { env: { config: true, server: true } },
    stream: { env: { server: true } },
    Head: { env: { server: true }, cumulative: true },
    title: { env: { server: true, client: true } },
    description: { env: { server: true, client: true } },
    image: { env: { server: true } },
    viewport: { env: { server: true } },
    favicon: { env: { server: true }, global: true },
    lang: { env: { server: true, client: true } },
    bodyHtmlBegin: { env: { server: true }, cumulative: true, global: true },
    bodyHtmlEnd: { env: { server: true }, cumulative: true, global: true },
    headHtmlBegin: { env: { server: true }, cumulative: true, global: true },
    headHtmlEnd: { env: { server: true }, cumulative: true, global: true },
    // cumulative for Vike extensions
    htmlAttributes: { env: { server: true }, global: true, cumulative: true },
    bodyAttributes: { env: { server: true }, global: true, cumulative: true },
    rootAttributes: { env: { server: true }, global: true, cumulative: true },
    onBeforeRenderHtml: { env: { server: true }, cumulative: true },
    onAfterRenderHtml: { env: { server: true }, cumulative: true },
    onBeforeRenderClient: { env: { client: true }, cumulative: true },
    onAfterRenderClient: { env: { client: true }, cumulative: true },
    qwik: { env: { server: true, config: true }, global: true },
  },

  vite: async () => ({ plugins: await vikeQwikPlugins() }),
}

export default vikeQwik
