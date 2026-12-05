export type CookieOptions = {
  path?: string
  domain?: string
  /** In seconds */
  maxAge?: number
  expires?: Date
  httpOnly?: boolean
  secure?: boolean
  sameSite?: 'strict' | 'lax' | 'none'
  partitioned?: boolean
}

/** The request's cookies; `set()` and `delete()` answer with a `Set-Cookie` header */
export type Cookies = {
  /** The cookie's value: the one set earlier in this request, else the request's */
  get(name: string): string | undefined
  /** Every cookie by name, as `get()` sees them */
  getAll(): Record<string, string>
  has(name: string): boolean
  set(name: string, value: string, options?: CookieOptions): void
  delete(name: string, options?: Pick<CookieOptions, 'path' | 'domain'>): void
}

type CookieSource = {
  /** The request's Cookie header */
  requestCookie: string | null | undefined
  /** The response's headers, in the order they were set: the cookies set so far in this request */
  responseHeaders(): Headers[]
  /** Throws once the response's headers are sent */
  assertCanSet(): void
  append(setCookie: string): void
}

export function createCookies(source: CookieSource): Cookies {
  function readCookies(): Map<string, string> {
    const all = new Map<string, string>()
    for (const pair of source.requestCookie?.split(';') ?? []) {
      const [name, value] = splitPair(pair)
      if (name && !all.has(name)) all.set(name, value)
    }
    for (const headers of source.responseHeaders()) {
      for (const setCookie of headers.getSetCookie()) {
        const [name, value] = splitPair(setCookie.split(';', 1)[0]!)
        if (isExpiredSetCookie(setCookie)) all.delete(name)
        else all.set(name, value)
      }
    }
    return all
  }
  const cookies: Cookies = {
    get: (name) => readCookies().get(name),
    getAll: () => Object.fromEntries(readCookies()),
    has: (name) => readCookies().has(name),
    set(name, value, options = {}) {
      source.assertCanSet()
      source.append(serializeCookie(name, value, options))
    },
    delete(name, options) {
      cookies.set(name, '', { ...options, maxAge: 0 })
    },
  }
  return cookies
}

/** pageContext.cookies while pre-rendering, which has no request nor response */
export const noCookies = createCookies({
  requestCookie: null,
  responseHeaders: () => [],
  assertCanSet() {
    throw new Error("[vike-qwik] Can't set a cookie while pre-rendering, which has no response")
  },
  append() {},
})

// A valid Max-Age wins over Expires, see RFC 6265
function isExpiredSetCookie(setCookie: string): boolean {
  const maxAge = /;\s*max-age=(-?\d+)\s*(;|$)/i.exec(setCookie)?.[1]
  if (maxAge !== undefined) return Number(maxAge) <= 0
  const expires = /;\s*expires=([^;]*)/i.exec(setCookie)?.[1]
  return expires !== undefined && Date.parse(expires) <= Date.now()
}

function splitPair(pair: string): [string, string] {
  const at = pair.indexOf('=')
  const value = at === -1 ? '' : pair.slice(at + 1).trim()
  return [(at === -1 ? pair : pair.slice(0, at)).trim(), decode(value)]
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/

export function serializeCookie(name: string, value: string, options: CookieOptions = {}): string {
  if (!TOKEN.test(name)) throw new Error(`[vike-qwik] Invalid cookie name ${JSON.stringify(name)}`)
  for (const attr of ['path', 'domain'] as const) {
    if (options[attr] !== undefined && /[;\r\n]/.test(options[attr]!)) {
      throw new Error(`[vike-qwik] Invalid cookie ${attr} ${JSON.stringify(options[attr])}`)
    }
  }
  let setCookie = `${name}=${encodeURIComponent(value)}`
  if (options.path) setCookie += `; Path=${options.path}`
  if (options.domain) setCookie += `; Domain=${options.domain}`
  if (options.maxAge !== undefined) setCookie += `; Max-Age=${Math.floor(options.maxAge)}`
  if (options.expires) setCookie += `; Expires=${options.expires.toUTCString()}`
  if (options.httpOnly) setCookie += '; HttpOnly'
  if (options.secure) setCookie += '; Secure'
  if (options.sameSite) setCookie += `; SameSite=${options.sameSite[0]!.toUpperCase()}${options.sameSite.slice(1)}`
  if (options.partitioned) setCookie += '; Partitioned'
  return setCookie
}
