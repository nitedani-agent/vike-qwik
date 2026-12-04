import { useConstant, useContext, useServerData } from '@qwik.dev/core'
import { PageContextId, type PageContextQwik } from './context.js'

/**
 * The page's context: what Vike sends to the browser (`pageId`, `routeParams`, `data`, the URL, the error page's
 * `is404`, and each `+passToClient` property), the same on the server and in the browser. It updates on client
 * navigation.
 *
 * https://vike.dev/usePageContext
 */
export function usePageContext(): PageContextQwik {
  // A static root provides none, see VikeQwikStaticRoot: a component rendering again in the browser keeps what it read on the server
  return useContext(PageContextId, null) ?? useConstant(() => useServerData<PageContextQwik>('vikeQwikPageContext')!)
}
