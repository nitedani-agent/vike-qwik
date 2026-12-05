import { getEventListeners } from 'node:events'
import { expect, test, vi } from 'vitest'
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

test('runs without Promise.withResolvers(), as on Node.js 20', async () => {
  const { withResolvers } = Promise
  ;(Promise as any).withResolvers = undefined
  try {
    const htmlStream = createHtmlStream(undefined, (html) => html)
    const drained = htmlStream.writer.write('x'.repeat(64 * 1024))
    await htmlStream.shellReady
    const reader = htmlStream.readable.getReader()
    expect((await reader.read()).value).toHaveLength(64 * 1024)
    await drained
    htmlStream.end('<p id="after"></p>')
    expect(new TextDecoder().decode((await reader.read()).value)).to.equal('<p id="after"></p>')
    expect((await reader.read()).done).to.equal(true)
  } finally {
    Promise.withResolvers = withResolvers
  }
})

test('a synchronous end, in the shell or after it, leaves no timer behind', () => {
  vi.useFakeTimers()
  try {
    const getShell = vi.fn((html: string) => html)
    const inShell = createHtmlStream(undefined, getShell)
    inShell.writer.write('<div id="root"></div>')
    expect(getShell).not.toHaveBeenCalled()
    inShell.end('')
    expect(getShell).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).to.equal(0)

    const afterShell = createHtmlStream(undefined, (html) => html)
    afterShell.writer.write('<div id="root">')
    vi.runAllTimers()
    afterShell.writer.write('<p></p>')
    afterShell.end('</div>')
    expect(vi.getTimerCount()).to.equal(0)
  } finally {
    vi.useRealTimers()
  }
})

test('a shell over 64 KiB waits for its turn, so that getShell() gets the whole root tag once', async () => {
  const getShell = vi.fn((html: string) => html)
  const htmlStream = createHtmlStream(undefined, getShell)
  const payload = 'a'.repeat(66 * 1024)
  const layout = 'b'.repeat(66 * 1024)
  expect(htmlStream.writer.write('<div id="root" data-payload="')).to.equal(undefined)
  expect(htmlStream.writer.write(payload)).to.equal(undefined)
  expect(htmlStream.writer.write('">')).to.equal(undefined)
  expect(htmlStream.writer.write(layout)).to.equal(undefined)
  expect(getShell).not.toHaveBeenCalled()
  await htmlStream.shellReady
  expect(getShell).toHaveBeenCalledOnce()
  expect(getShell.mock.calls[0]![0] === `<div id="root" data-payload="${payload}">${layout}`).to.equal(true)
})

test('after the shell, synchronous writes wait for the reader once 64 KiB of UTF-8 are queued', async () => {
  const htmlStream = createHtmlStream(undefined, (html) => html)
  htmlStream.writer.write('<div id="root">')
  await htmlStream.shellReady
  const reader = htmlStream.readable.getReader()
  await reader.read()
  // 16,500 bytes of UTF-8 in 5,500 UTF-16 code units
  const wide = '文'.repeat(5500)
  expect(htmlStream.writer.write(wide)).to.equal(undefined)
  expect(htmlStream.writer.write(wide)).to.equal(undefined)
  expect(htmlStream.writer.write(wide)).to.equal(undefined)
  const drained = htmlStream.writer.write(wide)
  expect(drained).toBeInstanceOf(Promise)
  expect(await Promise.race([drained, 'pending'])).to.equal('pending')
  expect((await reader.read()).value).toHaveLength(66000)
  await drained
  htmlStream.end('</div>')
})

test('a render that waits whenever write() asks it to reaches a slow reader whole and in order', async () => {
  const getShell = vi.fn((html: string) => html.replace('<div id="root">', '<div id="root" lang="en">'))
  const htmlStream = createHtmlStream(undefined, getShell)
  const chunk = (i: number) => String(i % 10).repeat(16 * 1024)
  htmlStream.writer.write('<div id="root">')
  await htmlStream.shellReady
  expect(htmlStream.writer.write(chunk(1))).to.equal(undefined)
  expect(htmlStream.writer.write(chunk(2))).to.equal(undefined)
  expect(htmlStream.writer.write(chunk(3))).to.equal(undefined)
  const drained = htmlStream.writer.write(chunk(4))
  expect(drained).toBeInstanceOf(Promise)
  expect(await Promise.race([drained, 'pending'])).to.equal('pending')
  const render = (async () => {
    await drained
    for (let i = 5; i <= 40; i++) await htmlStream.writer.write(chunk(i))
    htmlStream.end('</div>')
  })()
  let html = ''
  const decoder = new TextDecoder()
  const reader = htmlStream.readable.getReader()
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    html += decoder.decode(r.value, { stream: true })
    await new Promise((resolve) => setTimeout(resolve, 1))
  }
  await render
  let expected = '<div id="root" lang="en">'
  for (let i = 1; i <= 40; i++) expected += chunk(i)
  expect(html === expected + '</div>').to.equal(true)
  expect(getShell).toHaveBeenCalledOnce()
})

test('after the shell, the writes of a turn reach the reader as one chunk', async () => {
  const htmlStream = createHtmlStream(undefined, (html) => html)
  htmlStream.writer.write('<ul>')
  await htmlStream.shellReady
  const reader = htmlStream.readable.getReader()
  await reader.read()
  for (let i = 0; i < 1000; i++) expect(htmlStream.writer.write('<li>x</li>')).to.equal(undefined)
  expect(new TextDecoder().decode((await reader.read()).value)).to.equal('<li>x</li>'.repeat(1000))
  htmlStream.end('</ul>')
})

test('a surrogate pair split between two writes reaches the reader whole, after a turn or a 64 KiB flush', async () => {
  const htmlStream = createHtmlStream(undefined, (html) => html)
  htmlStream.writer.write('<p>')
  await htmlStream.shellReady
  htmlStream.writer.write('A😀B'.slice(0, 2))
  await new Promise((resolve) => setTimeout(resolve, 0))
  htmlStream.writer.write('A😀B'.slice(2))
  // 65,533 bytes, 'A' and the pair's first half fill the 64 KiB
  expect(htmlStream.writer.write('x'.repeat(65533) + 'A😀B'.slice(0, 2))).toBeInstanceOf(Promise)
  htmlStream.writer.write('A😀B'.slice(2))
  htmlStream.end('</p>')
  let html = ''
  const decoder = new TextDecoder()
  const reader = htmlStream.readable.getReader()
  for (let r = await reader.read(); !r.done; r = await reader.read()) html += decoder.decode(r.value, { stream: true })
  expect(html === `<p>A😀B${'x'.repeat(65533)}A😀B</p>`).to.equal(true)
})
