export { ssrEffect }

import type { ConfigEffect } from 'vike/types'

// The browser loads Page, Layout and Wrapper on demand, see virtual:vike-qwik:views
function ssrEffect({ configDefinedAt, configValue }: Parameters<ConfigEffect>[0]): ReturnType<ConfigEffect> {
  if (typeof configValue !== 'boolean') throw new Error(`${configDefinedAt} should be a boolean`)
  const env = { server: configValue, client: false }
  // Without SSR, Vike's client renders the page: Vike loads it for a Page in the browser, unless the page sets clientHooks
  const Page = { env: configValue ? env : { server: false, client: true } }
  return { meta: { Page, Layout: { env }, Wrapper: { env } } }
}
