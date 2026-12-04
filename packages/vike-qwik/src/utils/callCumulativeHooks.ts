export { callCumulativeHooks }

import { providePageContext } from 'vike/getPageContext'
import type { PageContext } from 'vike/types'
import { isCallable } from './isCallable.js'

async function callCumulativeHooks<T>(
  values: undefined | T[],
  pageContext: PageContext,
): Promise<(undefined | null | Exclude<T, Function>)[]> {
  if (!values) return []
  return Promise.all(
    values.map((val) => (isCallable(val) ? providePageContext(pageContext, () => val(pageContext)) : val)),
  )
}
