import { AsyncLocalStorage } from 'node:async_hooks'
import { describe, expect, test } from 'vitest'
import { readBodyText, readFrames, writeFrames } from './wire.js'

const encoder = new TextEncoder()

/** A body of the given chunks; `pulled` counts the chunks read */
function chunked(chunks: (string | Uint8Array)[]) {
  const state = { pulled: 0, canceled: false }
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      const chunk = chunks[state.pulled++]
      if (chunk === undefined) controller.close()
      else controller.enqueue(typeof chunk === 'string' ? encoder.encode(chunk) : chunk)
    },
    cancel() {
      state.canceled = true
    },
  }, { highWaterMark: 0 })
  return { body, state }
}

function post(body: ReadableStream<Uint8Array>, headers: Record<string, string> = {}) {
  return new Request('http://localhost/', { method: 'POST', body, headers, duplex: 'half' } as RequestInit)
}

describe('readBodyText()', () => {
  test('refuses a body announced over the limit without reading it', async () => {
    const { body, state } = chunked(['x'])
    expect(await readBodyText(post(body, { 'content-length': '11' }), 10)).toBe(null)
    expect(state.pulled).toBe(0)
  })

  test('stops reading a body without a length once it passes the limit', async () => {
    const { body, state } = chunked(['12345', '67890', 'x', 'never read'])
    expect(await readBodyText(post(body), 10)).toBe(null)
    expect(state.pulled).toBe(3)
    expect(state.canceled).toBe(true)
  })

  test('accepts a body of exactly the limit, a character split across chunks included', async () => {
    const euro = encoder.encode('€')
    const { body } = chunked(['1234567', euro.slice(0, 1), euro.slice(1)])
    expect(await readBodyText(post(body), 10)).toBe('1234567€')
  })
})

describe('readFrames()', () => {
  async function collect(frames: AsyncIterable<string>) {
    const all: string[] = []
    for await (const frame of frames) all.push(frame)
    return all
  }

  test('yields the lines across chunk boundaries, split characters and an unterminated last frame', async () => {
    const euro = encoder.encode('€')
    const { body } = chunked(['[1]\n[2', ']\n["', euro.slice(0, 2), euro.slice(2), '"]\n', '[4]'])
    expect(await collect(readFrames(body))).toEqual(['[1]', '[2]', '["€"]', '[4]'])
  })

  test('cancels the body when the consumer stops early', async () => {
    const { body, state } = chunked(['[1]\n', '[2]\n', '[3]\n'])
    for await (const frame of readFrames(body)) {
      expect(frame).toBe('[1]')
      break
    }
    expect(state.canceled).toBe(true)
    expect(state.pulled).toBe(1)
  })

  test('an abort ends a read that is waiting for the server', async () => {
    let canceled = false
    const body = new ReadableStream<Uint8Array>({
      cancel() {
        canceled = true
      },
    })
    const controller = new AbortController()
    const frames = readFrames(body, controller.signal)
    const next = frames.next()
    controller.abort()
    expect(await next).toEqual({ done: true, value: undefined })
    expect(canceled).toBe(true)
  })
})

describe('writeFrames()', () => {
  test('serializes one value per line, only as the reader pulls', async () => {
    let produced = 0
    async function* values() {
      for (const value of [1, 2, 3]) {
        produced++
        yield value
      }
    }
    const reader = (await writeFrames(values(), async (value) => JSON.stringify([value]))).getReader()
    const decoder = new TextDecoder()
    expect(decoder.decode((await reader.read()).value)).toBe('[1]\n')
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(produced).toBe(1)
    expect(decoder.decode((await reader.read()).value)).toBe('[2]\n')
  })

  test('an iterable failing before its first value rejects, so that the call fails instead of its response', async () => {
    async function* values() {
      throw new Error('Not logged in')
    }
    await expect(writeFrames(values(), async (value) => JSON.stringify(value))).rejects.toThrow('Not logged in')
  })

  test('an iterable failing after its first value ends the body with the frame of its error, and the body ends cleanly', async () => {
    async function* values() {
      yield 1
      throw new Error('Not logged in')
    }
    const body = await writeFrames(values(), async (value) => JSON.stringify(value), undefined, async (err) => JSON.stringify(String(err)))
    expect(await new Response(body).text()).toBe('1\n\0"Error: Not logged in"\n')
  })

  test("each step of the iterable runs in `run`, e.g. in the request's context, its cancellation included", async () => {
    const storage = new AsyncLocalStorage<string>()
    const steps: (string | undefined)[] = []
    async function* values() {
      try {
        for (;;) {
          steps.push(storage.getStore())
          yield 'tick'
        }
      } finally {
        steps.push(`return in ${storage.getStore()}`)
      }
    }
    const run = <T>(step: () => T) => storage.run('request', step)
    const reader = (await writeFrames(values(), async (value) => JSON.stringify(value), run)).getReader()
    await reader.read()
    await reader.read()
    await reader.cancel()
    expect(steps).toEqual(['request', 'request', 'return in request'])
  })

  test("a value that doesn't serialize ends the body with the frame of its error at once, and the iterable's finally runs in `run`", async () => {
    const storage = new AsyncLocalStorage<string>()
    const finalized: (string | undefined)[] = []
    let releaseCursor!: () => void
    const cursorReleased = new Promise<void>((resolve) => (releaseCursor = resolve))
    async function* values() {
      try {
        yield 1
        yield () => {}
      } finally {
        await cursorReleased
        finalized.push(storage.getStore())
      }
    }
    const serialize = async (value: unknown) => {
      if (typeof value === 'function') throw new Error("Can't serialize a function")
      return JSON.stringify(value)
    }
    const run = <T>(step: () => T) => storage.run('request', step)
    const body = await writeFrames(values(), serialize, run, async (err) => JSON.stringify(String(err)))
    expect(await new Response(body).text()).toBe('1\n\0"Error: Can\'t serialize a function"\n')
    expect(finalized).toEqual([])
    releaseCursor()
    await new Promise((resolve) => setTimeout(resolve))
    expect(finalized).toEqual(['request'])
  })
})
