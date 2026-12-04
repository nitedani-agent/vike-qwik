import { component$, jsx, noSerialize, useContextProvider, useServerData, useSignal, useStore, type JSXOutput, type NoSerialize } from '@qwik.dev/core'
import type { PageContextView } from '../integration/pageContextView.js'
import { PageContextId, RouteViewId, type PageContextQwik, type RouteView, type View } from './context.js'

/** The root of the Qwik container: the page's Wrappers, Layouts and Page, around which the browser commits each client navigation */
export const VikeQwikRoot = component$<{ pageContext: PageContextView; passToClient: string[]; view?: NoSerialize<View> }>((props) => {
  // The server gets the components from Vike; they never enter Qwik's state, which can't serialize them
  const serverView = useServerData<View>('vikeQwikView')
  const route = useSignal<RouteView>({
    pageId: props.pageContext.pageId,
    passToClient: props.passToClient,
    view: noSerialize(props.view ?? serverView),
  })
  const pageContext = useStore(props.pageContext as PageContextQwik)
  useContextProvider(PageContextId, pageContext)
  useContextProvider(RouteViewId, route)
  // The browser finds the root's context from this element; Qwik puts its loader in it, not in the page's first element
  return (
    <>
      <div hidden data-vike-qwik-outlet />
      {getViewElement(route.value.view, route.value.pageId)}
    </>
  )
})

/** The root of an HTML-only page, which the browser never renders. A component reading props or providing a context
 * makes Qwik send its state: doing neither, a page without handlers has no script. usePageContext() reads serverData. */
export const VikeQwikStaticRoot = component$(() => {
  const pageContext = useServerData<PageContextQwik>('vikeQwikPageContext')!
  return <>{getViewElement(useServerData<View>('vikeQwikView'), pageContext.pageId)}</>
})

function getViewElement(view: View | undefined, pageId: string | null): JSXOutput {
  let el: JSXOutput = view?.Page ? jsx(view.Page, {}, pageId) : null
  // Vike lists them innermost first; keyed from the outermost, a layout two pages share stays mounted across navigation
  const wrap = (components: View['Layouts'], name: string) =>
    components.forEach((Component, i) => (el = jsx(Component, { children: el }, `${name}-${components.length - 1 - i}`)))
  wrap(view?.Layouts ?? [], 'layout')
  wrap(view?.Wrappers ?? [], 'wrapper')
  return el
}
