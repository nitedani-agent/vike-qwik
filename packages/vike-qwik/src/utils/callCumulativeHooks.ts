export { callCumulativeHooks }

import type { PageContext } from 'vike/types'
import { isCallable } from './isCallable.js'

async function callCumulativeHooks<T>(
  values: undefined | T[],
  pageContext: PageContext,
): Promise<(undefined | null | Exclude<T, Function>)[]> {
  if (!values) return []
  // In the browser, it's Vike's client router: a page with Server Routing loads it only for its hooks
  const { providePageContext } = await import('vike/getPageContext')
  return Promise.all(
    values.map((val) => (isCallable(val) ? providePageContext(pageContext, () => val(pageContext)) : val)),
  )
}
