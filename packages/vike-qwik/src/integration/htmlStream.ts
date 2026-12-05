export { createHtmlStream }

import type { StreamWriter } from '@qwik.dev/core/internal'

const HIGH_WATER_MARK = 64 * 1024

/**
 * The page's HTML as a Web stream, from what Qwik writes. What the render writes before it first waits (e.g. for a
 * useResource$()) is the shell, sent at `shellReady`, when the head can still take what the components set, and
 * `getShell()` can still change what Qwik wrote; what it writes later is sent as it comes.
 */
function createHtmlStream(abortSignal: AbortSignal | undefined, getShell: (html: string) => string) {
  const encoder = new TextEncoder()
  let controller!: ReadableStreamDefaultController<Uint8Array>
  let pending = ''
  let flushTimer: ReturnType<typeof setTimeout> | undefined
  let drained: Deferred | undefined
  // Closed, errored, or cancelled by its reader: Qwik's next write() ends its render
  let isDone = false
  const shellReady = deferred()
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
    new ByteLengthQueuingStrategy({ highWaterMark: HIGH_WATER_MARK }),
  )
  if (abortSignal?.aborted) onAbort()
  else abortSignal?.addEventListener('abort', onAbort)
  let isShell = true
  const flushShell = () => {
    clearTimeout(flushTimer)
    flushTimer = undefined
    isShell = false
    try {
      pending = getShell(pending)
    } catch (err) {
      return fail(err)
    }
    if (pending && !isDone) controller.enqueue(encoder.encode(pending))
    pending = ''
    shellReady.resolve()
  }
  const writer: StreamWriter = {
    write(chunk) {
      // Ends Qwik's render: nobody reads it anymore
      if (isDone) throw new Error('[vike-qwik] The HTML stream was cancelled')
      if (isShell) {
        // The shell waits a turn, so that the components' useConfig() can still set the root's attributes
        pending += chunk
        flushTimer ??= setTimeout(flushShell, 0)
        return
      }
      if (chunk) controller.enqueue(encoder.encode(chunk))
      if ((controller.desiredSize ?? 0) > 0) return
      return (drained ??= deferred()).promise
    },
  }
  return {
    readable,
    writer,
    shellReady: shellReady.promise,
    /** Sends `tail` after the rest, and closes the stream */
    end(tail: string) {
      if (isShell) {
        pending += tail
        flushShell()
      } else if (tail && !isDone) controller.enqueue(encoder.encode(tail))
      if (!isDone) controller.close()
      stop(undefined)
    },
    fail,
  }
}

type Deferred = ReturnType<typeof deferred>

function deferred() {
  let resolve!: () => void
  let reject!: (err: unknown) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}
