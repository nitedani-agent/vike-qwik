export { getPageContextView, getPassToClient }
export type { PageContextView }

import type { PageContext } from 'vike/types'

/** What a component reads with usePageContext(): what Vike sends to the browser, the same on the server and in the browser */
type PageContextView = {
  pageId: string | null
  routeParams: Record<string, string>
  data: unknown
  urlOriginal: string
  urlPathname: string
  urlParsed: { href: string; origin: string | null; pathname: string; search: Record<string, string>; searchAll: Record<string, string[]>; hash: string }
  is404: boolean | null
  isErrorPage: boolean
  abortReason?: unknown
  abortStatusCode?: number
  [passedToClient: string]: unknown
}

// Qwik may write what a component reads into the HTML: only what passToClient lets the browser see enters
function getPageContextView(pageContext: PageContext, passToClient: string[]): PageContextView {
  // With Server Routing, the browser's pageContext has no URL: it is the document's
  const urlParsed = pageContext.urlParsed ?? getUrlParsed(new URL(location.href))
  const view: PageContextView = {
    pageId: pageContext.pageId,
    routeParams: pageContext.routeParams,
    data: pageContext.data,
    urlOriginal: pageContext.urlOriginal ?? urlParsed.href.slice(urlParsed.origin!.length),
    urlPathname: pageContext.urlPathname ?? urlParsed.pathname,
    urlParsed: {
      href: urlParsed.href,
      origin: urlParsed.origin,
      pathname: urlParsed.pathname,
      search: urlParsed.search,
      searchAll: urlParsed.searchAll,
      // A request has no hash
      hash: pageContext.isClientSide ? urlParsed.hash : '',
    },
    is404: pageContext.is404 ?? null,
    isErrorPage: !!pageContext.isErrorPage,
  }
  if ('abortReason' in pageContext) view.abortReason = pageContext.abortReason
  if ('abortStatusCode' in pageContext) view.abortStatusCode = pageContext.abortStatusCode
  for (const prop of passToClient) {
    const res = getPropVal(pageContext, prop)
    if (res) setPropVal(view, prop, res.value)
  }
  return view
}

/** The paths of the +passToClient values, without vike-qwik's own */
function getPassToClient(passToClientValues: unknown[][] = []): string[] {
  return passToClientValues
    .flat()
    .map((el) => (typeof el === 'string' ? el : (el as { prop: string }).prop))
    .filter((prop) => prop !== '_configViaHook')
}

function getUrlParsed(url: URL): PageContextView['urlParsed'] {
  const searchAll: Record<string, string[]> = {}
  for (const [key, value] of url.searchParams) (searchAll[key] ??= []).push(value)
  const { href, origin, pathname, hash } = url
  return { href, origin, pathname, search: Object.fromEntries(url.searchParams), searchAll, hash: hash.slice(1) }
}

// The same dotted paths as Vike's passToClient: 'user.id' reads pageContext.user.id, 'a\\.b' reads pageContext['a.b']
function getPropKeys(prop: string): string[] {
  return prop.split(/(?<!\\)\./).map((key) => key.replace(/\\\./g, '.'))
}

function getPropVal(obj: object, prop: string): null | { value: unknown } {
  let value: unknown = obj
  for (const key of getPropKeys(prop)) {
    if (!isObject(value) || !(key in value)) return null
    value = value[key]
  }
  return { value }
}

function setPropVal(obj: Record<string, unknown>, prop: string, value: unknown): void {
  const keys = getPropKeys(prop)
  let current = obj
  for (const key of keys.slice(0, -1)) {
    // Copies each object on the path, so publishing 'user.id' doesn't publish the user object's other properties
    const next = Object.hasOwn(current, key) ? current[key] : (current[key] = {})
    if (!isObject(next)) return
    current = next
  }
  current[keys.at(-1)!] = value
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
