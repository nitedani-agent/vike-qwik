import type { JSXOutput } from '@qwik.dev/core'
import type { configsCumulative } from '../integration/headSettings.js'
import type { TagAttributes } from '../utils/getTagAttributesString.js'
import type { ConfigViaHook } from './Config.js'

type ConfigsCumulative = (typeof configsCumulative)[number]

export type ConfigViaHookResolved = Omit<ConfigViaHook, ConfigsCumulative> & {
  Head?: JSXOutput[]
  bodyAttributes?: TagAttributes[]
  htmlAttributes?: TagAttributes[]
  rootAttributes?: TagAttributes[]
}

export type PageContextInternal = {
  _configViaHook?: ConfigViaHookResolved
  /** Set once the HTML's `<head>` is composed, or in the browser once the page rendered */
  _headAlreadySet?: boolean
  /** The server's request, set by vike-qwik's middleware */
  _vikeQwikRequest?: Request
}
