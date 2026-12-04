export { ssrEffect }

import type { ConfigEffect } from 'vike/types'

// Page, Layout and Wrapper never load through Vike's client entry: the browser loads them on demand, see virtual:vike-qwik:views
function ssrEffect({ configDefinedAt, configValue }: Parameters<ConfigEffect>[0]): ReturnType<ConfigEffect> {
  if (typeof configValue !== 'boolean') throw new Error(`${configDefinedAt} should be a boolean`)
  const env = { server: configValue, client: false }
  const meta = { Page: { env }, Layout: { env }, Wrapper: { env } }
  // Without SSR, Vike's client renders the page
  return configValue ? { meta } : { meta, clientHooks: true }
}
