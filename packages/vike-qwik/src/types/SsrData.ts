import type { ConfigViaHook } from './Config.js'
import type { RequestContext } from '../rpc/requestContext.js'

/** Qwik's serverData `vikeQwik`, request-local: Qwik never serializes it */
export type SsrData = {
  setConfig(config: ConfigViaHook): void
  requestContext: RequestContext
}
