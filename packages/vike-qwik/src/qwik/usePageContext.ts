import { useContext, useServerData } from '@qwik.dev/core'
import { PageContextId, type PageContextQwik } from './context.js'

/**
 * The page's context: what Vike sends to the browser (`pageId`, `routeParams`, `data`, the URL, the error page's
 * `is404`, and each `+passToClient` property), the same on the server and in the browser. It updates on client
 * navigation.
 *
 * https://vike.dev/usePageContext
 */
export function usePageContext(): PageContextQwik {
  // An HTML-only page's root provides none, see VikeQwikStaticRoot
  return useContext(PageContextId, null) ?? useServerData<PageContextQwik>('vikeQwikPageContext')!
}
