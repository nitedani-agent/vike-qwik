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
  pageContext._headAlreadySet = false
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
  // As on the server: a page without a title, lang or description has none, or the default lang, not the previous page's
  applyHeadSettings(
    getHeadSetting<string | null>('title', pageContext) ?? '',
    getHeadSetting<string | null>('lang', pageContext) ?? null,
    getHeadSetting<string | null>('description', pageContext) ?? null,
  )
  pageContext._headAlreadySet = true
  await callCumulativeHooks(pageContext.config.onAfterRenderClient, pageContext)
}
