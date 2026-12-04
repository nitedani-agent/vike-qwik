export { setConfigViaHook }

import type { PageContext } from 'vike/types'
import type { ConfigViaHook } from '../types/Config.js'
import type { PageContextInternal } from '../types/PageContextInternal.js'
import { configsClientSide, configsCumulative } from './headSettings.js'

function setConfigViaHook(config: ConfigViaHook, pageContext: PageContext & PageContextInternal): void {
  const configViaHook = (pageContext._configViaHook ??= {}) as Record<string, unknown>
  for (const [configName, configValue] of Object.entries(config)) {
    // The HTML-only settings are of no use on client navigation, and may not serialize
    if (pageContext.isClientSideNavigation && !(configsClientSide as readonly string[]).includes(configName)) continue
    if ((configsCumulative as readonly string[]).includes(configName)) {
      if (configValue) ((configViaHook[configName] ??= []) as unknown[]).push(configValue)
    } else if (configValue !== undefined) {
      configViaHook[configName] = configValue
    }
  }
}
