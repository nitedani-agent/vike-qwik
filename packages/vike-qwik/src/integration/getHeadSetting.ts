export { getHeadSetting }

import type { PageContext } from 'vike/types'
import { configsCumulative } from './headSettings.js'
import type { ConfigViaHookResolved, PageContextInternal } from '../types/PageContextInternal.js'
import { isCallable } from '../utils/isCallable.js'

function getHeadSetting<T>(
  configName: keyof ConfigViaHookResolved,
  pageContext: PageContext & PageContextInternal,
): undefined | T {
  // Set by useConfig()
  const valFromHook = pageContext._configViaHook?.[configName]
  // Set by +configName.js
  const valFromConfig = (pageContext.config as Record<string, unknown>)[configName]
  const getCallable = (val: unknown) => (isCallable(val) ? val(pageContext) : val)
  if (!(configsCumulative as readonly string[]).includes(configName)) {
    if (valFromHook !== undefined) return valFromHook as T
    return getCallable(valFromConfig) as T
  }
  // pageContext.config lists the values by decreasing precedence; useConfig()'s take precedence over all
  return [...((valFromConfig as unknown[]) ?? [])].reverse().map(getCallable).concat((valFromHook as unknown[]) ?? []) as T
}
