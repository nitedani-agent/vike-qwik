// The Qwik APIs the server uses, several of them internal to Qwik 2's release candidates: they change only here
export { renderRoot, renderHeadHtml, callServerFunction }
export type { RenderRootOptions }

import { inlinedQrl, jsx, type JSXOutput } from '@qwik.dev/core'
import { _deserialize, _getContextContainer, _isJSXNode, _isQwikComponent, type StreamWriter } from '@qwik.dev/core/internal'
import { _serialize } from '@qwik.dev/core/internal/serializer'
import { renderToStream, renderToString, setServerPlatform } from '@qwik.dev/core/server'
// @ts-ignore virtual module of vike-qwik's Vite plugin
import { manifest } from 'virtual:vike-qwik:manifest'
import { VikeQwikRoot, VikeQwikStaticRoot } from 'vike-qwik/__internal/VikeQwikRoot'
import type { View } from '../qwik/context.js'
import type { PageContextView } from '../integration/pageContextView.js'
import { runWithRequestContext } from 'vike-qwik/__internal/requestContextStorage'
import type { RequestContext } from '../rpc/requestContext.js'
import { QWIK_JSON, QWIK_JSON_STREAM, writeFrames } from '../rpc/wire.js'
import type { SsrData } from '../types/SsrData.js'
import type { QwikOptions } from '../types/Config.js'
import { escapeHtml } from '../utils/escapeHtml.js'

type RenderRootOptions = {
  pageContextView: PageContextView
  view: View
  ssrData: SsrData
  nonce: string | null
  containerAttributes: Record<string, string>
  preloader: QwikOptions['preloader']
  /** Whether Vike's client router can render another page into the root: else the root is static, and Qwik includes its loader only if the page has handlers */
  isClientRouting: boolean
}

/** Renders the page into the root container: to a string, or, given `stream`, chunk by chunk as Qwik writes it */
function renderRoot(options: RenderRootOptions, stream?: StreamWriter): Promise<string> {
  const { pageContextView, view, ssrData, nonce } = options
  const StaticRoot = () => {
    skipStateIfStatic(_getContextContainer())
    return jsx(VikeQwikStaticRoot, {})
  }
  const root: JSXOutput = options.isClientRouting ? jsx(VikeQwikRoot, { pageContext: pageContextView }) : jsx(StaticRoot, {})
  const renderOptions = {
    manifest,
    base: `${import.meta.env.BASE_URL}build/`,
    containerTagName: 'div',
    containerAttributes: options.containerAttributes,
    preloader: options.preloader ?? false,
    qwikLoader: options.isClientRouting ? 'module' : 'inline',
    // Qwik writes the nonce on its own scripts; it never serializes its serverData
    serverData: { ...(nonce ? { nonce } : {}), vikeQwik: ssrData, vikeQwikView: view, vikeQwikPageContext: pageContextView },
  } as const
  if (!stream) return renderToString(root, renderOptions).then(({ html }) => html)
  const streaming = { inOrder: { strategy: 'direct' } } as const
  return renderToStream(root, { ...renderOptions, stream, streaming }).then(() => '')
}

type SsrContainer = { isStatic(): boolean; emitStateData(): unknown; emitVNodeData(segmentId?: string): unknown }

// A static root's state is only its page context: a page without handlers has no use for it, and it may not serialize (e.g. a function in +data that +title calls)
// TODO: remove once Qwik skips the state of a container without handlers (no Qwik issue yet)
function skipStateIfStatic(container: unknown): void {
  const ssr = container as SsrContainer | undefined
  if (typeof ssr?.isStatic !== 'function' || typeof ssr.emitStateData !== 'function' || typeof ssr.emitVNodeData !== 'function') {
    throw new Error("[vike-qwik] This version of Qwik isn't supported: its SSR container has no isStatic(), emitStateData() or emitVNodeData()")
  }
  const { emitStateData, emitVNodeData } = ssr
  // Qwik calls them once the page is rendered, when isStatic() knows whether the page has a handler
  ssr.emitStateData = () => (ssr.isStatic() ? undefined : emitStateData.call(ssr))
  ssr.emitVNodeData = (segmentId) => (ssr.isStatic() ? undefined : emitVNodeData.call(ssr, segmentId))
}

const VOID_ELEMENTS = new Set(['base', 'link', 'meta'])
const RAW_TEXT_ELEMENTS = new Set(['script', 'style'])

/** The HTML of +Head's and <Head>'s JSX: static tags, as Qwik renders only containers */
function renderHeadHtml(node: JSXOutput, nonce: string | null): string {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (Array.isArray(node)) return node.map((child) => renderHeadHtml(child, nonce)).join('')
  if (typeof node === 'string' || typeof node === 'number') return escapeHtml(String(node))
  if (!_isJSXNode(node)) throw new Error(`[vike-qwik] +Head and <Head> got ${String(node)}, which isn't JSX`)
  const { type } = node
  if (typeof type === 'function') {
    if (_isQwikComponent(type)) {
      throw new Error('[vike-qwik] +Head and <Head> take tags and plain functions returning tags, not a component$()')
    }
    // Fragment, or a function component
    return renderHeadHtml((type as (props: unknown) => JSXOutput)(node.props), nonce)
  }
  const tag = String(type)
  const attributes: Record<string, unknown> = { ...(node.props as Record<string, unknown>) }
  let innerHtml: string | undefined = (attributes.dangerouslySetInnerHTML as string | undefined) ?? undefined
  delete attributes.children
  delete attributes.dangerouslySetInnerHTML
  if (tag === 'script' && nonce && attributes.nonce === undefined) attributes.nonce = nonce
  let html = `<${tag}`
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false || value === null || value === undefined || name.endsWith('$')) continue
    if (!/^[a-zA-Z_:][-a-zA-Z0-9_:.]*$/.test(name)) throw new Error(`[vike-qwik] Invalid attribute name ${JSON.stringify(name)}`)
    html += value === true ? ` ${name}` : ` ${name}="${escapeHtml(String(value))}"`
  }
  html += '>'
  if (VOID_ELEMENTS.has(tag)) return html
  if (innerHtml === undefined) {
    const { children } = node as { children: JSXOutput }
    innerHtml = RAW_TEXT_ELEMENTS.has(tag) ? rawText(tag, children) : renderHeadHtml(children, nonce)
  }
  return `${html}${innerHtml}</${tag}>`
}

// A <script> or <style> holds text the browser doesn't decode: only the text ending the element is escaped
function rawText(tag: string, children: JSXOutput): string {
  const text = [children].flat(Infinity as 1).filter((child) => typeof child === 'string' || typeof child === 'number').join('')
  return text.replace(new RegExp(`</(${tag})`, 'gi'), '<\\/$1')
}

/** Answers a call of a server$() function, which only `serverFunctions` can name */
async function callServerFunction(
  serverFunctions: Record<string, () => Promise<unknown>>,
  hash: string,
  body: string,
  requestContext: RequestContext,
): Promise<{ status: number; contentType?: string; body?: string | ReadableStream<Uint8Array> }> {
  const load = Object.hasOwn(serverFunctions, hash) ? serverFunctions[hash] : undefined
  if (!load) return { status: 404 }
  let data: unknown
  try {
    data = await _deserialize(body)
  } catch {
    return { status: 400 }
  }
  if (!Array.isArray(data) || !(Array.isArray(data[0]) || data[0] === undefined)) return { status: 400 }
  await load()
  // The registry the function's module filled when it loaded
  await setServerPlatform(manifest)
  const qrl = inlinedQrl<(...args: unknown[]) => unknown>(null, hash, data.slice(1))
  const run = <T>(step: () => T) => runWithRequestContext(requestContext, step)
  const onError = (err: unknown) => {
    console.error(err)
    // The cause stays in the server's log
    return _serialize(new Error('[vike-qwik] The server$() function failed'))
  }
  let result: unknown
  try {
    result = await run(() => qrl.apply(requestContext, (data[0] as unknown[] | undefined) ?? []))
    // Settling its first value before answering, a streamed function failing before it fails the call too
    if (isAsyncIterable(result)) {
      return { status: 200, contentType: QWIK_JSON_STREAM, body: await writeFrames(result, _serialize, run, onError) }
    }
  } catch (err) {
    return { status: 500, contentType: QWIK_JSON, body: await onError(err) }
  }
  return { status: 200, contentType: QWIK_JSON, body: await _serialize(result) }
}

function isAsyncIterable(value: unknown): value is AsyncIterable<unknown> {
  return typeof value === 'object' && value !== null && Symbol.asyncIterator in value
}
