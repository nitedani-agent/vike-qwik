import { $, implicit$FirstArg, useServerData, type QRL } from '@qwik.dev/core'
import { _deserialize, _getContextHostElement, _regInlinedQrl } from '@qwik.dev/core/internal'
import { isServer } from '@qwik.dev/core/build'
import { _serialize } from '@qwik.dev/core/internal/serializer'
import type { RequestContext } from '../rpc/requestContext.js'
import { ERROR_FRAME_PREFIX, QFN_KEY, QWIK_JSON, QWIK_JSON_STREAM, readFrames } from '../rpc/wire.js'
import type { SsrData } from '../types/SsrData.js'
import { getCurrentRequestContext } from './requestContextStorage.js'

export type { RequestContext } from '../rpc/requestContext.js'
export type { CookieOptions, Cookies } from '../rpc/cookies.js'

export type ServerFunction = (this: RequestContext, ...args: any[]) => any
type Callable<T extends ServerFunction> = (...args: Parameters<T>) => Promise<Awaited<ReturnType<T>>>
/** A `server$()` function: it takes an `AbortSignal` as an optional first argument */
export type ServerQRL<T extends ServerFunction> = QRL<Callable<T>> & ((signal: AbortSignal, ...args: Parameters<T>) => ReturnType<Callable<T>>)

/** @internal The form of `server$()` that Qwik's optimizer generates */
export function serverQrl<T extends ServerFunction>(qrl: QRL<T>): ServerQRL<T> {
  if (isServer) {
    // So that a request can call it on a server that never rendered the component declaring it
    _regInlinedQrl(qrl)
    const captured = qrl.getCaptured()
    if (captured && captured.length > 0 && !_getContextHostElement()) {
      throw new Error('[vike-qwik] A server$() function declared outside a component can only capture module-level values')
    }
  }
  return $(async function (this: unknown, ...args: unknown[]) {
    const signal = args[0] instanceof AbortSignal ? (args.shift() as AbortSignal) : undefined
    if (isServer) {
      // While a page renders, or in a server$() call: a direct call, with its request
      const requestContext = getCurrentRequestContext() ?? useServerData<SsrData>('vikeQwik')?.requestContext
      if (!requestContext) {
        throw new Error('[vike-qwik] A server$() function called on the server runs only while a page renders, or in another server$() function')
      }
      return qrl.apply(requestContext, args as Parameters<T>)
    }
    const hash = qrl.getHash()
    // DOM events and nodes aren't values to send
    const sent = args.map((arg) => (arg instanceof Event || arg instanceof Node ? null : arg))
    const captured = qrl.getCaptured() ?? []
    const res = await fetch(`?${QFN_KEY}=${hash}`, {
      method: 'POST',
      headers: { 'Content-Type': QWIK_JSON, Accept: `${QWIK_JSON}, ${QWIK_JSON_STREAM}`, 'X-QRL': hash },
      body: await _serialize([sent, ...captured]),
      signal,
    })
    return readResponse(res, signal)
  }) as unknown as ServerQRL<T>
}

/**
 * Declare a function that runs on the server, callable from the browser. Its code and what it imports stay out of the
 * browser's bundles; a call is a POST to the current page's URL. `this` is the call's `RequestContext`: its request,
 * cookies and the app's `+middleware` context.
 *
 * Any browser can call it, and the page's `+guard` doesn't run for it: check authorization in the function.
 */
export const server$: <T extends ServerFunction>(fn: T) => ServerQRL<T> = /*#__PURE__*/ implicit$FirstArg(serverQrl) as any

async function readResponse(res: Response, signal: AbortSignal | undefined): Promise<unknown> {
  const contentType = res.headers.get('Content-Type')?.split(';')[0]!.trim().toLowerCase()
  if (res.ok && contentType === QWIK_JSON_STREAM && res.body) {
    const body = res.body
    return (async function* () {
      for await (const frame of readFrames(body, signal)) {
        if (frame.startsWith(ERROR_FRAME_PREFIX)) throw await _deserialize(frame.slice(ERROR_FRAME_PREFIX.length))
        yield await _deserialize(frame)
      }
    })()
  }
  if (contentType === QWIK_JSON) {
    const value = await _deserialize(await res.text())
    if (!res.ok) throw value
    return value
  }
  void res.body?.cancel()
  throw new Error(`[vike-qwik] server$() call failed: HTTP ${res.status}${res.redirected ? ` after a redirect to ${res.url}` : ''}`)
}
