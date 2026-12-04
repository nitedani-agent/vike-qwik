import type { ConfigViaHook } from '../types/Config.js'
import { useConfig } from './useConfig.js'

/**
 * Set the page's head settings from a component, like `useConfig()`: `<Config title="..." />`.
 *
 * https://vike.dev/useConfig
 */
export function Config(props: ConfigViaHook): null {
  useConfig()(props)
  return null
}
