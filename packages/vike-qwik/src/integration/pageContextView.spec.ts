import { expect, test, vi } from 'vitest'
import type { PageContext } from 'vike/types'
import { getPageContextView, getPassToClient } from './pageContextView.js'

function pageContext(extra: Record<string, unknown>): PageContext {
  return {
    pageId: '/pages/index',
    routeParams: {},
    data: undefined,
    urlOriginal: '/?q=1#top',
    urlPathname: '/',
    urlParsed: { href: 'http://localhost/?q=1#top', origin: null, pathname: '/', search: { q: '1' }, searchAll: { q: ['1'] }, hash: 'top' },
    isClientSide: false,
    ...extra,
  } as unknown as PageContext
}

test('a dotted path copies only that property: the rest of the object stays on the server', () => {
  const user = { name: 'Alice', sessionToken: 'secret' }
  const view = getPageContextView(pageContext({ user }), ['user.name'])
  expect(view.user).toEqual({ name: 'Alice' })
  expect(user).toEqual({ name: 'Alice', sessionToken: 'secret' })
})

test("an escaped dot reads a key with a dot; a missing path isn't set", () => {
  const view = getPageContextView(pageContext({ 'a.b': 1, a: { c: 2 } }), ['a\\.b', 'a.c', 'a.missing', 'nope.x'])
  expect(view['a.b']).toBe(1)
  expect(view.a).toEqual({ c: 2 })
  expect('nope' in view).toBe(false)
})

test('the server has no hash: the view is the same as the one the browser hydrates with', () => {
  expect(getPageContextView(pageContext({}), []).urlParsed.hash).toBe('')
  expect(getPageContextView(pageContext({ isClientSide: true }), []).urlParsed.hash).toBe('top')
})

test("passToClient flattens every config's list and leaves out the integration's own props", () => {
  const passToClient = [['user.name', { prop: 'theme', once: true }], ['_configViaHook', '_badge', 'data']]
  expect(getPassToClient(passToClient)).toEqual(['user.name', 'theme', '_badge', 'data'])
})

test("with Server Routing, the browser's view has the document's URL", () => {
  vi.stubGlobal('location', new URL('http://localhost:3000/mpa-csr?a=1&a=2#top'))
  try {
    const view = getPageContextView({ pageId: '/pages/mpa-csr', routeParams: {}, isClientSide: true } as unknown as PageContext, [])
    expect(view.urlOriginal).toBe('/mpa-csr?a=1&a=2#top')
    expect(view.urlPathname).toBe('/mpa-csr')
    expect(view.urlParsed).toEqual({
      href: 'http://localhost:3000/mpa-csr?a=1&a=2#top',
      origin: 'http://localhost:3000',
      pathname: '/mpa-csr',
      search: { a: '2' },
      searchAll: { a: ['1', '2'] },
      hash: 'top',
    })
  } finally {
    vi.unstubAllGlobals()
  }
})
