// https://vike.dev/onRenderClient
export { onRenderClient }

import type { PageContextClient } from 'vike/types'
import type { PageContextInternal } from '../types/PageContextInternal.js'

// Vike preloads what it imports, as the page loads: it imports nothing, and a resumable page's first render does nothing
async function onRenderClient(pageContext: PageContextClient & PageContextInternal): Promise<void> {
  const rootElement = document.querySelector<HTMLElement>('[data-vike-qwik-root]')
  if (!rootElement) throw new Error("[vike-qwik] The page's root element is missing: is +rootAttributes removing data-vike-qwik-root?")
  // With hydrationCanBeAborted, a first render can come after a navigation that aborted the first one: the DOM tells
  if (pageContext.isHydration && rootElement.hasAttribute('q:container')) {
    pageContext._headAlreadySet = true
    return
  }
  const { renderClient } = await import('../runtime/renderClient.js')
  await renderClient(pageContext, rootElement)
}
