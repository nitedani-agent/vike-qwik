export { createHtmlStream }

import type { StreamWriter } from '@qwik.dev/core/internal'

/**
 * The page's HTML as a Web stream, from what Qwik writes. Each time the render waits (e.g. for a useResource$()), what
 * it wrote so far is sent; the first time is `shellReady`, when the head can still take what the components set, and
 * `getShell()` can still change what Qwik wrote.
 */
function createHtmlStream(abortSignal: AbortSignal | undefined, getShell: (html: string) => string) {
  const encoder = new TextEncoder()
  let controller!: ReadableStreamDefaultController<Uint8Array>
  let pending = ''
  let flushTimer: ReturnType<typeof setTimeout> | undefined
  let drained: PromiseWithResolvers<void> | undefined
  // Closed, errored, or cancelled by its reader: Qwik's next write() ends its render
  let isDone = false
  const shellReady = Promise.withResolvers<void>()
  const stop = (err: unknown) => {
    isDone = true
    clearTimeout(flushTimer)
    abortSignal?.removeEventListener('abort', onAbort)
    drained?.resolve()
    shellReady.reject(err)
  }
  const fail = (err: unknown) => {
    controller.error(err)
    stop(err)
  }
  // Vike doesn't log an error that is its abortSignal's reason
  const onAbort = () => fail(abortSignal!.reason)
  const readable = new ReadableStream<Uint8Array>(
    {
      start: (c) => void (controller = c),
      pull() {
        drained?.resolve()
        drained = undefined
      },
      cancel: () => stop(new Error('[vike-qwik] The HTML stream was cancelled')),
    },
    new ByteLengthQueuingStrategy({ highWaterMark: 64 * 1024 }),
  )
  if (abortSignal?.aborted) onAbort()
  else abortSignal?.addEventListener('abort', onAbort)
  let isShell = true
  const flush = () => {
    flushTimer = undefined
    if (isShell) {
      isShell = false
      try {
        pending = getShell(pending)
      } catch (err) {
        return fail(err)
      }
    }
    if (pending && !isDone) controller.enqueue(encoder.encode(pending))
    pending = ''
    shellReady.resolve()
  }
  const writer: StreamWriter = {
    write(chunk) {
      // Ends Qwik's render: nobody reads it anymore
      if (isDone) throw new Error('[vike-qwik] The HTML stream was cancelled')
      pending += chunk
      flushTimer ??= setTimeout(flush, 0)
      if ((controller.desiredSize ?? 0) > 0) return
      return (drained ??= Promise.withResolvers()).promise
    },
  }
  return {
    readable,
    writer,
    shellReady: shellReady.promise,
    /** Sends `tail` after the rest, and closes the stream */
    end(tail: string) {
      pending += tail
      flush()
      if (!isDone) controller.close()
      stop(undefined)
    },
    fail,
  }
}
