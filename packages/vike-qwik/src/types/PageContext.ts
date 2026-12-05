import type { Cookies } from '../rpc/cookies.js'

// https://vike.dev/pageContext#typescript
declare global {
  namespace Vike {
    interface PageContextServer {
      /**
       * The request's cookies; `set()` and `delete()` answer with a `Set-Cookie` header.
       *
       * While pre-rendering, which has no request, it reads no cookie and `set()` and `delete()` throw; your own `+onCreatePageContext` runs before it's set.
       */
      cookies: Cookies
      /** The page rendered to HTML, set before `+onAfterRenderHtml` (not with `ssr: false`). */
      pageHtmlString?: string
      /** The page rendered to an HTML stream (`+stream: true`, not with `ssr: false`), set before `+onAfterRenderHtml` once its shell is ready: what follows a pending `useResource$()` still streams. */
      pageHtmlStream?: ReadableStream<Uint8Array>
    }
  }
}
