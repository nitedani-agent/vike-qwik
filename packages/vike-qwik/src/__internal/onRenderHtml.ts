// https://vike.dev/onRenderHtml
export { onRenderHtml }

import type { Component, JSXOutput } from '@qwik.dev/core'
import { dangerouslySkipEscape, escapeInject } from 'vike/server'
import type { PageContextServer } from 'vike/types'
import { assertRenderMode } from '../integration/assertRenderMode.js'
import { getHeadSetting } from '../integration/getHeadSetting.js'
import { configsClientSide } from '../integration/headSettings.js'
import { createHtmlStream } from '../integration/htmlStream.js'
import { getPageContextView, getPassToClient } from '../integration/pageContextView.js'
import { setConfigViaHook } from '../integration/setConfigViaHook.js'
import { renderHeadHtml, renderRoot, type RenderRootOptions } from '../runtime/qwikRuntimeServer.js'
import { createCookies } from '../rpc/cookies.js'
import { runWithRequestContext } from 'vike-qwik/__internal/requestContextStorage'
import type { RequestContext } from '../rpc/requestContext.js'
import type { HtmlInjection, Viewport } from '../types/Config.js'
import type { PageContextInternal } from '../types/PageContextInternal.js'
import type { SsrData } from '../types/SsrData.js'
import { callCumulativeHooks } from '../utils/callCumulativeHooks.js'
import { escapeJavaScriptExpression } from '../utils/escapeJavaScriptExpression.js'
import { getTagAttributesString, type TagAttributes } from '../utils/getTagAttributesString.js'
import { setTagAttributes } from '../utils/setTagAttributes.js'

type PageContext = PageContextServer & PageContextInternal

async function onRenderHtml(pageContext: PageContext): Promise<ReturnType<typeof escapeInject>> {
  const { isClientRuntimeLoaded } = pageContext.config as { isClientRuntimeLoaded?: boolean }
  // So that vike dev fails too: virtual:vike-qwik:views checks it when vike build builds it
  assertRenderMode(pageContext.pageId, pageContext.config.ssr, isClientRuntimeLoaded)
  await callCumulativeHooks(pageContext.config.onBeforeRenderHtml, pageContext)
  const nonce = pageContext.cspNonce ?? null
  const rootAttributes = getRootAttributes(pageContext)
  const isClientRouting = isClientRuntimeLoaded !== false && pageContext.config.clientRouting !== false
  if (pageContext.config.ssr !== false) await renderPageRoot(pageContext, { rootAttributes, nonce, isClientRouting })
  await callCumulativeHooks(pageContext.config.onAfterRenderHtml, pageContext)

  const headHtml = await getHeadHtml(pageContext, nonce)
  const { headHtmlBegin, headHtmlEnd, bodyHtmlBegin, bodyHtmlEnd } = await getHtmlInjections(pageContext)
  const htmlAttributes = mergeTagAttributes(getHeadSetting<TagAttributes[]>('htmlAttributes', pageContext))
  let lang = getHeadSetting<string | null>('lang', pageContext)
  if (lang === undefined) lang = 'en'
  const htmlAttributesString = getTagAttributesString({ ...htmlAttributes, lang: lang ?? htmlAttributes.lang })
  const bodyAttributesString = getTagAttributesString(mergeTagAttributes(getHeadSetting<TagAttributes[]>('bodyAttributes', pageContext)))
  removeServerOnlyConfigViaHook(pageContext)

  // Qwik renders the root element itself, as its container
  const root =
    pageContext.pageHtmlStream ??
    (pageContext.pageHtmlString !== undefined
      ? dangerouslySkipEscape(pageContext.pageHtmlString)
      : dangerouslySkipEscape(`<div${getTagAttributesString({ ...rootAttributes, 'data-vike-qwik-root': '' })}></div>`))

  return escapeInject`<!DOCTYPE html>
<html${dangerouslySkipEscape(htmlAttributesString)}>
  <head>
    <meta charset="UTF-8" />
    ${headHtmlBegin}
    ${headHtml}
    ${headHtmlEnd}
  </head>
  <body${dangerouslySkipEscape(bodyAttributesString)}>
    ${bodyHtmlBegin}
    ${root}
    ${bodyHtmlEnd}
  </body>
</html>`
}

/** Renders the page into its root: pageContext.pageHtmlString, or pageContext.pageHtmlStream once its shell is ready */
async function renderPageRoot(
  pageContext: PageContext,
  { rootAttributes, nonce, isClientRouting }: { rootAttributes: Record<string, string>; nonce: string | null; isClientRouting: boolean },
): Promise<void> {
  let lateTitle: string | undefined
  const requestContext = getRequestContext(pageContext)
  const ssrData: SsrData = {
    setConfig(config) {
      if (!pageContext._headAlreadySet) setConfigViaHook(config, pageContext)
      // The <head> is sent: only the title can still change, with a script after the page
      else if (config.title !== undefined) lateTitle = config.title ?? ''
    },
    requestContext,
  }
  const options: RenderRootOptions = {
    pageContextView: getPageContextView(pageContext, getPassToClient(pageContext.config.passToClient)),
    view: {
      Page: pageContext.config.Page,
      Layouts: (pageContext.config.Layout ?? []) as Component<any>[],
      Wrappers: (pageContext.config.Wrapper ?? []) as Component<any>[],
    },
    ssrData,
    nonce,
    containerAttributes: { ...rootAttributes, 'data-vike-qwik-root': '' },
    preloader: pageContext.config.qwik?.preloader,
    isClientRouting,
  }
  // Qwik writes the root's tag before the components' useConfig() set theirs
  const setRootTagAttributes = (html: string) => setTagAttributes(html, rootAttributes, getRootAttributes(pageContext))
  if (pageContext.config.stream) {
    const htmlStream = createHtmlStream(pageContext.abortSignal, setRootTagAttributes)
    runWithRequestContext(requestContext, () => renderRoot(options, htmlStream.writer)).then(() => htmlStream.end(getTitleScript(lateTitle, nonce)), htmlStream.fail)
    await htmlStream.shellReady
    pageContext.pageHtmlStream = htmlStream.readable
  } else {
    pageContext.pageHtmlString = setRootTagAttributes(await runWithRequestContext(requestContext, () => renderRoot(options)))
  }
}

async function getHeadHtml(pageContext: PageContext, nonce: string | null) {
  const favicon = getHeadSetting<string | null>('favicon', pageContext)
  const title = getHeadSetting<string | null>('title', pageContext)
  const description = getHeadSetting<string | null>('description', pageContext)
  const image = getHeadSetting<string | null>('image', pageContext)
  const viewport = getHeadSetting<Viewport>('viewport', pageContext)
  const heads = await Promise.all(
    (pageContext.config.Head ?? []).map((Head) => (typeof Head === 'function' ? Head(pageContext) : Head)),
  )
  // From here on, the components' useConfig() can only change the title
  pageContext._headAlreadySet = true
  const headElementsHtml = [...heads, ...(pageContext._configViaHook?.Head ?? [])]
    .map((head) => renderHeadHtml(head as JSXOutput, nonce))
    .join('\n')
  const nonceAttr = nonce ? ` nonce="${nonce}"` : ''
  return escapeInject`${!title ? '' : escapeInject`<title>${title}</title><meta property="og:title" content="${title}" data-vike-qwik />`}
    ${dangerouslySkipEscape(getViewportTag(viewport))}
    ${dangerouslySkipEscape(headElementsHtml)}
    ${!favicon ? '' : escapeInject`<link rel="icon" href="${favicon}" />`}
    ${!description ? '' : escapeInject`<meta name="description" content="${description}" data-vike-qwik /><meta property="og:description" content="${description}" data-vike-qwik />`}
    ${!image ? '' : escapeInject`<meta property="og:image" content="${image}"><meta name="twitter:card" content="summary_large_image">`}
    ${
      // Qwik's hot updates, see https://qwik.dev/docs/advanced/vite/
      dangerouslySkipEscape(import.meta.env.DEV ? `<script type="module" src="${import.meta.env.BASE_URL}@id/@qwik-hmr-bridge"${nonceAttr}></script>` : '')
    }`
}

function getViewportTag(viewport: Viewport | undefined): string {
  if (viewport === 'responsive' || viewport === undefined) return '<meta name="viewport" content="width=device-width,initial-scale=1">'
  if (typeof viewport === 'number') return `<meta name="viewport" content="width=${viewport}">`
  return ''
}

// A string for each attribute: Qwik writes them on its container
function getRootAttributes(pageContext: PageContext): Record<string, string> {
  const attributes: Record<string, string> = {}
  const merged: TagAttributes = { id: 'root', ...mergeTagAttributes(getHeadSetting<TagAttributes[]>('rootAttributes', pageContext)) }
  for (const [name, value] of Object.entries(merged)) {
    if (value !== false && value !== null && value !== undefined) attributes[name] = value === true ? '' : String(value)
  }
  return attributes
}

function mergeTagAttributes(tagAttributesList: TagAttributes[] = []): TagAttributes {
  return Object.assign({}, ...tagAttributesList)
}

async function getHtmlInjections(pageContext: PageContext) {
  const { config } = pageContext
  const render = async (hooks: HtmlInjection[] | undefined) =>
    dangerouslySkipEscape((await callCumulativeHooks(hooks, pageContext)).join(''))
  const [headHtmlBegin, headHtmlEnd, bodyHtmlBegin, bodyHtmlEnd] = await Promise.all([
    render(config.headHtmlBegin),
    render(config.headHtmlEnd),
    render(config.bodyHtmlBegin),
    render(config.bodyHtmlEnd),
  ])
  return { headHtmlBegin, headHtmlEnd, bodyHtmlBegin, bodyHtmlEnd }
}

function getTitleScript(title: string | undefined, nonce: string | null): string {
  if (title === undefined) return ''
  // Vike's nonce is base64: it needs no escaping
  return `<script${nonce ? ` nonce="${nonce}"` : ''}>document.title = ${escapeJavaScriptExpression(JSON.stringify(title))}</script>`
}

// The browser applies only the settings of configsClientSide on navigation; the others may not serialize
function removeServerOnlyConfigViaHook(pageContext: PageContext) {
  const configViaHook = pageContext._configViaHook as Record<string, unknown> | undefined
  if (!configViaHook) return
  for (const configName of Object.keys(configViaHook)) {
    if (!(configsClientSide as readonly string[]).includes(configName)) delete configViaHook[configName]
  }
  if (Object.keys(configViaHook).length === 0) delete pageContext._configViaHook
}

function getRequestContext(pageContext: PageContext): RequestContext {
  const request = pageContext._vikeQwikRequest ?? getPrerenderRequest(pageContext)
  return {
    request,
    headers: request.headers,
    cookies: pageContext.cookies ?? noCookies,
    locals: pageContext as unknown as Record<string, unknown>,
    pageContext,
  }
}

// Pre-rendering has no request
function getPrerenderRequest(pageContext: PageContext): Request {
  const headers = new Headers((pageContext.headersOriginal ?? pageContext.headers ?? {}) as HeadersInit)
  return new Request(new URL(pageContext.urlOriginal, `http://${headers.get('host') ?? 'localhost'}`), { headers })
}

const noCookies = createCookies({
  requestCookie: null,
  responseHeaders: () => [],
  assertCanSet() {
    throw new Error("[vike-qwik] Can't set a cookie while pre-rendering, which has no response")
  },
  append() {},
})
