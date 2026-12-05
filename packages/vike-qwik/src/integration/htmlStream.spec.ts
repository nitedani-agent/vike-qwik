import { getEventListeners } from 'node:events'
import { expect, test } from 'vitest'
import { createHtmlStream } from './htmlStream.js'

test("a shell that doesn't transform rejects shellReady and errors the stream, and stops the render", async () => {
  const htmlStream = createHtmlStream(undefined, () => {
    throw new Error('Invalid attribute')
  })
  htmlStream.writer.write('<div id="root"></div>')
  htmlStream.end('')
  await expect(htmlStream.shellReady).rejects.toThrow('Invalid attribute')
  await expect(htmlStream.readable.getReader().read()).rejects.toThrow('Invalid attribute')
  expect(() => htmlStream.writer.write('<p>')).toThrow()
})

test('an abort after the shell fails the pending read, stops the render and removes its listener', async () => {
  const abortController = new AbortController()
  const htmlStream = createHtmlStream(abortController.signal, (html) => html)
  htmlStream.writer.write('<p id="before"></p>')
  await htmlStream.shellReady
  const reader = htmlStream.readable.getReader()
  expect(new TextDecoder().decode((await reader.read()).value)).to.equal('<p id="before"></p>')
  const read = reader.read()
  abortController.abort(new Error('Client disconnected'))
  await expect(read).rejects.toThrow('Client disconnected')
  expect(getEventListeners(abortController.signal, 'abort')).toHaveLength(0)
  expect(() => htmlStream.writer.write('<p>')).toThrow()
  // What Qwik's render does next: its write() threw
  htmlStream.fail(new Error('The HTML stream was cancelled'))
})

test('an abort before the shell rejects shellReady and the read', async () => {
  const abortController = new AbortController()
  const htmlStream = createHtmlStream(abortController.signal, (html) => html)
  htmlStream.writer.write('<p id="before"></p>')
  abortController.abort(new Error('Client disconnected'))
  await expect(htmlStream.shellReady).rejects.toThrow('Client disconnected')
  await expect(htmlStream.readable.getReader().read()).rejects.toThrow('Client disconnected')
  expect(getEventListeners(abortController.signal, 'abort')).toHaveLength(0)
})

test('an already aborted signal rejects shellReady at once', async () => {
  const signal = AbortSignal.abort(new Error('Client disconnected'))
  const htmlStream = createHtmlStream(signal, (html) => html)
  expect(getEventListeners(signal, 'abort')).toHaveLength(0)
  await expect(htmlStream.shellReady).rejects.toThrow('Client disconnected')
  expect(() => htmlStream.writer.write('<p>')).toThrow()
})

test("the reader's cancel() stops the render and removes the abort listener", async () => {
  const abortController = new AbortController()
  const htmlStream = createHtmlStream(abortController.signal, (html) => html)
  htmlStream.writer.write('<p id="before"></p>')
  await htmlStream.shellReady
  await htmlStream.readable.cancel()
  expect(getEventListeners(abortController.signal, 'abort')).toHaveLength(0)
  expect(() => htmlStream.writer.write('<p>')).toThrow()
})
