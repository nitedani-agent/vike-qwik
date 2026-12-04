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
