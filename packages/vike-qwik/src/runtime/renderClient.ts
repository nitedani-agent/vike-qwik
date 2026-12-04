export { renderClient }

import type { PageContextClient } from 'vike/types'
import { getHeadSetting } from '../integration/getHeadSetting.js'
import { applyHeadSettings } from '../integration/headSettings.js'
import type { View } from '../qwik/context.js'
import type { PageContextInternal } from '../types/PageContextInternal.js'
import { callCumulativeHooks } from '../utils/callCumulativeHooks.js'

type PageContext = PageContextClient & PageContextInternal & { abortSignal?: AbortSignal }

/** Renders the page in the browser: on client navigation, and on the first render of a page without SSR */
async function renderClient(pageContext: PageContext, rootElement: HTMLElement): Promise<void> {
  pageContext._headAlreadySet = pageContext.isHydration
  await callCumulativeHooks(pageContext.config.onBeforeRenderClient, pageContext)
  const [{ renderView }, { loadView }] = await Promise.all([
    import('./qwikRuntimeClient.js'),
    // @ts-ignore virtual module of vike-qwik's Vite plugin
    import('virtual:vike-qwik:views') as Promise<{ loadView(pageId: string): Promise<View & { passToClient: string[] }> }>,
  ])
  // Vike renders a page, or the error page
  const { passToClient, ...view } = await loadView(pageContext.pageId!)
  // The user navigated away
  if (pageContext.abortSignal?.aborted && !pageContext.isHydration) return
  await renderView(rootElement, pageContext, view, passToClient)
  if (pageContext.abortSignal?.aborted && !pageContext.isHydration) return
  if (!pageContext.isHydration) {
    applyHeadSettings(
      getHeadSetting<string | null>('title', pageContext),
      // As on the server: a page without lang gets the default, not the previous page's
      getHeadSetting<string | null>('lang', pageContext) ?? null,
      getHeadSetting<string | null>('description', pageContext),
    )
  }
  pageContext._headAlreadySet = true
  await callCumulativeHooks(pageContext.config.onAfterRenderClient, pageContext)
}
