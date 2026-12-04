import { createContextId, type Component, type NoSerialize, type Signal } from '@qwik.dev/core'
import type { PageContextView } from '../integration/pageContextView.js'

/** The components rendering a page: its +Page, +Layout and +Wrapper */
export type View = { Page?: Component<any>; Layouts: Component<any>[]; Wrappers: Component<any>[] }
/** What the root renders; the browser sets it on each client navigation */
export type RouteView = { pageId: string | null; passToClient: string[]; view: NoSerialize<View> }

export type PageContextQwik = PageContextView & Vike.PageContext

export const PageContextId = createContextId<PageContextQwik>('vike-qwik.pageContext')
export const RouteViewId = createContextId<Signal<RouteView>>('vike-qwik.routeView')
