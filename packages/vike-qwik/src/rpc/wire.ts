/** The query parameter, also in the X-QRL header, naming the server$() function a POST calls */
export const QFN_KEY = 'qfunc'
export const QWIK_JSON = 'application/qwik-json'
export const QWIK_JSON_STREAM = 'text/qwik-json-stream'
export const BODY_SIZE_LIMIT = 1024 * 1024
/** Starts the last frame of a text/qwik-json-stream body whose iterable failed: the failure, serialized */
export const ERROR_FRAME_PREFIX = '\0'

/** The request's body as text, or null once it is over `limit` bytes: reads no further than that */
export async function readBodyText(request: Request, limit: number): Promise<string | null> {
  const length = request.headers.get('content-length')
  if (length !== null && Number(length) > limit) {
    void request.body?.cancel()
    return null
  }
  if (!request.body) return ''
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let text = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return text + decoder.decode()
      size += value.byteLength
      if (size > limit) {
        void reader.cancel()
        return null
      }
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    reader.releaseLock()
  }
}

/** Splits a text/qwik-json-stream body into its frames, one serialized value per line, as they arrive */
export async function* readFrames(body: ReadableStream<Uint8Array>, signal?: AbortSignal): AsyncGenerator<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  const onAbort = () => void reader.cancel(signal!.reason).catch(() => {})
  signal?.addEventListener('abort', onAbort)
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop()!
      yield* lines
    }
    buffer += decoder.decode()
    if (buffer) yield buffer
  } finally {
    signal?.removeEventListener('abort', onAbort)
    // A consumer that stops early, or an aborted call, stops the server's iterator
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

/**
 * A text/qwik-json-stream body of the iterable's values, each serialized on a line of its own. It settles once the
 * first value does, so that an iterable failing before it rejects. `run` runs each step of the iterable. A later
 * failure ends the body with the frame `onError` returns, so that the response still ends cleanly.
 */
export async function writeFrames(
  iterable: AsyncIterable<unknown>,
  serialize: (value: unknown) => Promise<string>,
  run: <T>(step: () => T) => T = (step) => step(),
  onError?: (err: unknown) => Promise<string>,
): Promise<ReadableStream<Uint8Array>> {
  const encoder = new TextEncoder()
  const iterator = iterable[Symbol.asyncIterator]()
  let first: IteratorResult<unknown> | undefined = await run(() => iterator.next())
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        let frame: string
        let isSuspended = false
        try {
          const { done, value } = first ?? (await run(() => iterator.next()))
          first = undefined
          if (done) return controller.close()
          isSuspended = true
          frame = await serialize(value)
        } catch (err) {
          // The value doesn't serialize: the iterable, suspended at it, runs its finally blocks while the error frame goes out
          if (isSuspended) {
            try {
              void run(() => iterator.return?.())?.catch(console.error)
            } catch (cleanupErr) {
              console.error(cleanupErr)
            }
          }
          if (!onError) throw err
          controller.enqueue(encoder.encode(`${ERROR_FRAME_PREFIX}${await onError(err)}\n`))
          return controller.close()
        }
        controller.enqueue(encoder.encode(`${frame}\n`))
      },
      async cancel() {
        await run(() => iterator.return?.())
      },
    },
    { highWaterMark: 0 },
  )
}
