import { describe, expect, test } from 'vitest'
import { createCookies, serializeCookie } from './cookies.js'

function setup(requestCookie: string | null, { canSet = true } = {}) {
  const response = new Headers()
  const cookies = createCookies({
    requestCookie,
    responseHeaders: () => [response],
    assertCanSet() {
      if (!canSet) throw new Error('headers sent')
    },
    append: (setCookie) => response.append('Set-Cookie', setCookie),
  })
  return { cookies, response }
}

describe('createCookies()', () => {
  test("parses the request's cookies: the first of a duplicate wins, values are decoded and may contain '='", () => {
    const { cookies } = setup('a=1; b=x%20y; a=2; token=abc==; bad=%E0%A4%A; flag')
    expect(cookies.getAll()).toEqual({ a: '1', b: 'x y', token: 'abc==', bad: '%E0%A4%A', flag: '' })
  })

  test("reads back what this request set or deleted, over the request's values", () => {
    const { cookies, response } = setup('session=old; theme=dark')
    cookies.set('session', 'new value', { path: '/', httpOnly: true })
    cookies.delete('theme', { path: '/' })
    expect(cookies.get('session')).toBe('new value')
    expect(cookies.has('theme')).toBe(false)
    expect(response.getSetCookie()).toEqual(['session=new%20value; Path=/; HttpOnly', 'theme=; Path=/; Max-Age=0'])
  })

  test('an expired cookie is gone for the rest of the request: a valid Max-Age wins over Expires', () => {
    const { cookies } = setup('obsolete=yes; kept=yes; dropped=yes')
    cookies.set('obsolete', '', { expires: new Date(0) })
    cookies.set('kept', 'still', { maxAge: 60, expires: new Date(0) })
    cookies.set('dropped', 'gone', { maxAge: -1, expires: new Date(Date.UTC(2100, 0, 1)) })
    expect(cookies.getAll()).toEqual({ kept: 'still' })
    expect(cookies.has('obsolete')).toBe(false)
    expect(cookies.get('obsolete')).toBe(undefined)
  })

  test('refuses to set once the response is sent', () => {
    const { cookies } = setup(null, { canSet: false })
    expect(() => cookies.set('a', '1')).toThrow('headers sent')
  })
})

describe('serializeCookie()', () => {
  test('writes every attribute', () => {
    const expires = new Date(Date.UTC(2030, 0, 1))
    const options = { path: '/', domain: 'example.com', maxAge: 60.9, expires, httpOnly: true, secure: true, sameSite: 'none', partitioned: true } as const
    expect(serializeCookie('id', 'a;b', options)).toBe(
      'id=a%3Bb; Path=/; Domain=example.com; Max-Age=60; Expires=Tue, 01 Jan 2030 00:00:00 GMT; HttpOnly; Secure; SameSite=None; Partitioned',
    )
  })

  test('refuses a name or an attribute that would inject another attribute', () => {
    expect(() => serializeCookie('a=b', '1')).toThrow('Invalid cookie name')
    expect(() => serializeCookie('a', '1', { path: '/; Domain=evil.com' })).toThrow('Invalid cookie path')
    expect(() => serializeCookie('a', '1', { domain: 'x\r\nSet-Cookie: b=2' })).toThrow('Invalid cookie domain')
  })
})
