import { _getAsyncLocalStorage } from '@qwik.dev/core/internal'
import type { RequestContext } from '../rpc/requestContext.js'

// Where the runtime has it: Qwik's serverData, which a direct server$() call also reads, is gone after an await
const AsyncLocalStorage = _getAsyncLocalStorage()
const storage = AsyncLocalStorage && new AsyncLocalStorage<RequestContext>()

/** Runs `fn` for the request: a server$() function it calls directly gets the request's context */
export function runWithRequestContext<T>(requestContext: RequestContext, fn: () => T): T {
  return storage ? storage.run(requestContext, fn) : fn()
}

export function getCurrentRequestContext(): RequestContext | undefined {
  return storage?.getStore()
}
