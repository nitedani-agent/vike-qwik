import { useServerData } from '@qwik.dev/core'
import { isServer } from '@qwik.dev/core/build'
import { getPageContext } from 'vike/getPageContext'
import type { PageContext } from 'vike/types'
import { applyHeadSettings } from '../integration/headSettings.js'
import { setConfigViaHook } from '../integration/setConfigViaHook.js'
import type { ConfigViaHook } from '../types/Config.js'
import type { PageContextInternal } from '../types/PageContextInternal.js'
import type { SsrData } from '../types/SsrData.js'
import { clientCommit } from './clientCommit.js'

/**
 * Set the page's head settings from a component or a Vike hook: `title`, `description`, `image`, `favicon`, `lang`,
 * `viewport`, `Head` and the `*Attributes`. Call it while the component renders, or synchronously in the hook.
 *
 * https://vike.dev/useConfig
 */
export function useConfig(): (config: ConfigViaHook) => void {
  // Vike hook
  const pageContext = getPageContext({ asyncHook: false }) as (PageContext & PageContextInternal) | null
  if (pageContext) {
    // In the browser, once the page's head is applied, e.g. in +onAfterRenderClient
    if (!isServer && pageContext._headAlreadySet) return (config) => applyHeadSettings(config.title, config.lang, config.description)
    return (config) => setConfigViaHook(config, pageContext)
  }

  // Component
  if (isServer) {
    const ssr = useServerData<SsrData>('vikeQwik')
    if (!ssr) throw new Error('[vike-qwik] useConfig() must be called while a component renders, or in a Vike hook')
    return (config) => ssr.setConfig(config)
  }
  return (config) => {
    // On client navigation, onRenderClient() applies the head after the page rendered, with useConfig()'s precedence
    if (clientCommit.pageContext) setConfigViaHook(config, clientCommit.pageContext)
    else applyHeadSettings(config.title, config.lang, config.description)
  }
}
