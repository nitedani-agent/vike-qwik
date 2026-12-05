// https://vike.dev/onCreatePageContext
export { onCreatePageContext }

import type { PageContextServer } from 'vike/types'
import { noCookies } from '../rpc/cookies.js'

// cookiesMiddleware sets them for a request; pre-rendering has none
function onCreatePageContext(pageContext: PageContextServer) {
  pageContext.cookies ??= noCookies
}
