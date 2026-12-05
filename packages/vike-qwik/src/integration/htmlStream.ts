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
  // What Qwik wrote that isn't sent yet, and its size in UTF-8
  let pending = ''
  let pendingBytes = 0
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
  const flush = (isFinal = false) => {
    clearTimeout(flushTimer)
    flushTimer = undefined
    let html = pending
    if (isShell) {
      isShell = false
      try {
        html = getShell(html)
      } catch (err) {
        return fail(err)
      }
    }
    // A surrogate pair that Qwik splits between two writes is encoded once whole
    const last = html.charCodeAt(html.length - 1)
    pending = !isFinal && last >= 0xd800 && last <= 0xdbff ? html.slice(-1) : ''
    pendingBytes = utf8Length(pending)
    html = html.slice(0, html.length - pending.length)
    if (html && !isDone) controller.enqueue(encoder.encode(html))
    shellReady.resolve()
  }
  const writer: StreamWriter = {
    write(chunk) {
      // Ends Qwik's render: nobody reads it anymore
      if (isDone) throw new Error('[vike-qwik] The HTML stream was cancelled')
      pending += chunk
      if (isShell) {
        // The shell waits a turn, so that the components' useConfig() can still set the root's attributes
        flushTimer ??= setTimeout(flush, 0)
        return
      }
      pendingBytes += utf8Length(chunk)
      if (pendingBytes >= HIGH_WATER_MARK) flush()
      else flushTimer ??= setTimeout(flush, 0)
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
      pending += tail
      flush(true)
      if (!isDone) controller.close()
      stop(undefined)
    },
    fail,
  }
}

// A surrogate pair counts 2 bytes per half, so that a pair split between two writes adds up to its 4
function utf8Length(text: string) {
  let length = text.length
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code >= 0x80) length += code < 0x800 || (code >= 0xd800 && code <= 0xdfff) ? 1 : 2
  }
  return length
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
