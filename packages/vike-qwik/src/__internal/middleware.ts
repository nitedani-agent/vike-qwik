// Vike loads +middleware at startup: this module imports Qwik only when a server$() function is called
export { cookiesMiddleware, serverFunctionMiddleware }

import { createCookies, type Cookies } from '../rpc/cookies.js'
import type { RequestContext } from '../rpc/requestContext.js'
import { BODY_SIZE_LIMIT, QFN_KEY, QWIK_JSON, readBodyText } from '../rpc/wire.js'

/** Gives every hook pageContext.cookies, and server$() functions this.cookies, and adds their Set-Cookie headers to the response */
function cookiesMiddleware(request: Request, context: Record<string, unknown>): (response: Response) => Response {
  const setCookies: string[] = []
  let sent = false
  const cookies = createCookies({
    requestCookie: request.headers.get('cookie'),
    responseHeaders: () => [new Headers(setCookies.map((setCookie): [string, string] => ['set-cookie', setCookie]))],
    assertCanSet() {
      if (sent) throw new Error("[vike-qwik] Can't set a cookie once the response's headers are sent, e.g. while the HTML or a server$() result streams")
    },
    append: (setCookie) => setCookies.push(setCookie),
  })
  context.cookies = cookies
  // For server$() functions that the page calls while it renders on the server
  context._vikeQwikRequest = request
  return (response) => {
    sent = true
    if (setCookies.length === 0) return response
    const headers = new Headers(response.headers)
    for (const setCookie of setCookies) headers.append('set-cookie', setCookie)
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
  }
}

/** Answers a server$() call: a POST to any page's URL with ?qfunc=<hash> */
async function serverFunctionMiddleware(request: Request, context: Record<string, unknown>): Promise<Response | undefined> {
  const url = new URL(request.url)
  const hash = url.searchParams.get(QFN_KEY)
  if (hash === null) return
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } })
  if (request.headers.get('content-type')?.split(';')[0]!.trim().toLowerCase() !== QWIK_JSON) return new Response(null, { status: 415 })
  if (request.headers.get('x-qrl') !== hash) return new Response(null, { status: 400 })
  if (isCrossSite(request, url)) return new Response(null, { status: 403 })
  const body = await readBodyText(request, BODY_SIZE_LIMIT)
  if (body === null) return new Response(null, { status: 413 })

  const cookies = context.cookies as Cookies | undefined
  if (!cookies) throw new Error("[vike-qwik] pageContext.cookies is missing: vike-qwik's cookiesMiddleware didn't run")
  const requestContext: RequestContext = { request, headers: request.headers, cookies, locals: context }
  const [{ callServerFunction }, { serverFunctions }] = await Promise.all([
    import('../runtime/qwikRuntimeServer.js'),
    // @ts-ignore virtual module of vike-qwik's Vite plugin
    import('virtual:vike-qwik:server-fns') as Promise<{ serverFunctions: Record<string, () => Promise<unknown>> }>,
  ])
  const answer = await callServerFunction(serverFunctions, hash, body, requestContext)
  return new Response(answer.body ?? null, {
    status: answer.status,
    headers: answer.contentType ? { 'content-type': answer.contentType, 'cache-control': 'no-store' } : {},
  })
}

// A browser sends a cross-site POST with Sec-Fetch-Site, and an older one with an Origin of another host
function isCrossSite(request: Request, url: URL): boolean {
  const site = request.headers.get('sec-fetch-site')
  if (site) return site !== 'same-origin'
  const origin = request.headers.get('origin')
  if (!origin) return false
  try {
    return new URL(origin).host !== (request.headers.get('host') ?? url.host)
  } catch {
    // e.g. `Origin: null`, which a browser sends for a sandboxed document
    return true
  }
}
