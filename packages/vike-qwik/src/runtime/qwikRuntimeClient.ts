// The Qwik APIs the browser uses, several of them internal to Qwik 2's release candidates: they change only here
export { renderView }

import { jsx, noSerialize, render } from '@qwik.dev/core'
import { _getDomContainer, _waitUntilRendered, _whenContainerDataReady } from '@qwik.dev/core/internal'
import { clientCommit } from 'vike-qwik/__internal/clientCommit'
import { PageContextId, RouteViewId, type PageContextQwik, type RouteView, type View } from 'vike-qwik/__internal/context'
import { VikeQwikRoot } from 'vike-qwik/__internal/VikeQwikRoot'
import type { PageContextClient } from 'vike/types'
import { getPageContextView } from '../integration/pageContextView.js'
import type { PageContextInternal } from '../types/PageContextInternal.js'

type PageContext = PageContextClient & PageContextInternal & { _vikeQwikPassToClient?: string[] }

/** Renders the page into the root: mounts it on the page without SSR, else changes the page in the root's existing container */
async function renderView(rootElement: HTMLElement, pageContext: PageContext, view: View): Promise<void> {
  if (!rootElement.hasAttribute('q:container')) {
    const passToClient = pageContext._vikeQwikPassToClient ?? []
    // @ts-ignore a script without types: it dispatches the container's events
    await import('@qwik.dev/core/qwikloader.js')
    await render(rootElement, jsx(VikeQwikRoot, { pageContext: getPageContextView(pageContext, passToClient), passToClient, view: noSerialize(view) }))
    return
  }
  const container = _getDomContainer(rootElement) as unknown as ClientContainer
  await _whenContainerDataReady(container as never, async () => {
    const outlet = rootElement.querySelector('[data-vike-qwik-outlet]')
    if (!outlet) throw new Error("[vike-qwik] The root container's outlet is missing")
    const vNode = container.vNodeLocate(outlet)
    const route = container.resolveContext<{ value: RouteView }>(vNode, RouteViewId)!
    const store = container.resolveContext<PageContextQwik>(vNode, PageContextId)! as Record<string, unknown>
    const pageContextView = getPageContextView(pageContext, route.value.passToClient)
    // useConfig() in the components sets the head that onRenderClient() applies after
    clientCommit.pageContext = pageContext
    try {
      // One commit: the components read the new page's context and render the new page in the same pass
      for (const key of Object.keys(store)) if (!(key in pageContextView)) delete store[key]
      Object.assign(store, pageContextView)
      route.value = { ...route.value, pageId: pageContext.pageId, view: noSerialize(view) }
      await _waitUntilRendered(container as never)
    } finally {
      clientCommit.pageContext = null
    }
  })
}

// The part of Qwik's internal client container this module uses
type ClientContainer = {
  vNodeLocate(element: Element): unknown
  resolveContext<T>(vNode: unknown, contextId: unknown): T | undefined
}
