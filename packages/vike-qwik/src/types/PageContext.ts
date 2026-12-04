import type { Cookies } from '../rpc/cookies.js'

// https://vike.dev/pageContext#typescript
declare global {
  namespace Vike {
    interface PageContextServer {
      /** The request's cookies; `set()` and `delete()` answer with a `Set-Cookie` header. */
      cookies: Cookies
      /** The page rendered to HTML, set before `+onAfterRenderHtml`. */
      pageHtmlString?: string
      /** The page rendered to an HTML stream (`+stream: true`), set before `+onAfterRenderHtml`. */
      pageHtmlStream?: ReadableStream<Uint8Array>
    }
  }
}
