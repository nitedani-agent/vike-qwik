import { expect, test } from 'vitest'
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
  const config = { passToClient: [['user.name', { prop: 'theme', once: true }], ['_vikeQwikPassToClient', 'data']] }
  expect(getPassToClient(pageContext({ config }))).toEqual(['user.name', 'theme', 'data'])
})
