import type { PageContextServer } from 'vike/types'
import type { Cookies } from './cookies.js'

/** `this` in a `server$()` function */
export type RequestContext = {
  /** The request calling the function; while a page renders, the page's request */
  request: Request
  /** The request's headers */
  headers: Headers
  /** The request's cookies; `set()` and `delete()` answer with a `Set-Cookie` header */
  cookies: Cookies
  /** The context the app's `+middleware` set */
  locals: Record<string, unknown>
  /** The page's context, when the function runs while the page renders on the server */
  pageContext?: PageContextServer
}
