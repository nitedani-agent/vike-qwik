import type { Component, JSXOutput } from '@qwik.dev/core'
import type { ImportString, PageContext, PageContextClient, PageContextServer } from 'vike/types'
import type { TagAttributes } from '../utils/getTagAttributesString.js'

// https://vike.dev/meta#typescript
declare global {
  namespace Vike {
    interface Config {
      /** The page's root component, a `component$()`. https://vike.dev/Page */
      Page?: Component<any>
      /** Wraps `<Page>` and renders it with `<Slot />`; kept across client navigation while it stays the same. https://vike.dev/Layout */
      Layout?: Component<any> | ImportString
      /** Wraps the `+Layout`s and `<Page>`, rendering them with `<Slot />`. https://vike.dev/Wrapper */
      Wrapper?: Component<any> | ImportString
      /** Tags added to `<head>`: a function of the pageContext returning JSX of `<meta>`, `<link>`, `<script>`... https://vike.dev/Head */
      Head?: Head
      /** `<title>` and `og:title`, also updated on client navigation. https://vike.dev/title */
      title?: string | null | ((pageContext: PageContext_) => string | null | undefined)
      /** `<meta name="description">` and `og:description`, also updated on client navigation. https://vike.dev/description */
      description?: string | null | ((pageContext: PageContext_) => string | null | undefined)
      /** `og:image` and `twitter:card`. https://vike.dev/image */
      image?: string | null | ((pageContext: PageContextServer_) => string | null | undefined)
      /** `<meta name="viewport">`: `'responsive'` (the default), a width in pixels, or `null` for none. https://vike.dev/viewport */
      viewport?: Viewport | ((pageContext: PageContextServer_) => Viewport | undefined)
      /** `<link rel="icon">`. https://vike.dev/favicon */
      favicon?: string | null | ((pageContext: PageContextServer_) => string | null | undefined)
      /** `<html lang>`, `'en'` by default, also updated on client navigation. https://vike.dev/lang */
      lang?: string | null | ((pageContext: PageContext_) => string | null | undefined)
      /** Raw HTML after `<body>`. https://vike.dev/bodyHtmlBegin */
      bodyHtmlBegin?: HtmlInjection
      /** Raw HTML before `</body>`. https://vike.dev/bodyHtmlEnd */
      bodyHtmlEnd?: HtmlInjection
      /** Raw HTML after `<head>`. https://vike.dev/headHtmlBegin */
      headHtmlBegin?: HtmlInjection
      /** Raw HTML before `</head>`. https://vike.dev/headHtmlEnd */
      headHtmlEnd?: HtmlInjection
      /** Attributes of `<html>`. https://vike.dev/htmlAttributes */
      htmlAttributes?: TagAttributes | ((pageContext: PageContextServer_) => TagAttributes | undefined)
      /** Attributes of `<body>`. https://vike.dev/bodyAttributes */
      bodyAttributes?: TagAttributes | ((pageContext: PageContextServer_) => TagAttributes | undefined)
      /** Attributes of the root element `<div id="root">`, the Qwik container. https://vike.dev/rootAttributes */
      rootAttributes?: TagAttributes | ((pageContext: PageContextServer_) => TagAttributes | undefined)
      /** `false` renders the page only in the browser. https://vike.dev/ssr */
      ssr?: boolean
      /** Stream the HTML: the content before a pending `useResource$()` arrives before it resolves. Ignored with `ssr: false`. https://vike.dev/stream */
      stream?: boolean
      /** Runs on the server before the page renders to HTML. https://vike.dev/onBeforeRenderHtml */
      onBeforeRenderHtml?: ((pageContext: PageContextServer_) => void) | ImportString
      /** Runs on the server after the page rendered to HTML: with `+stream: true`, once its shell is ready. With `ssr: false`, neither `pageHtmlString` nor `pageHtmlStream` is set. https://vike.dev/onAfterRenderHtml */
      onAfterRenderHtml?: ((pageContext: PageContextServer_) => void) | ImportString
      /** Runs in the browser before the page renders: on client navigation and for `ssr: false`. https://vike.dev/onBeforeRenderClient */
      onBeforeRenderClient?: ((pageContext: PageContextClient_) => void) | ImportString
      /** Runs in the browser after the page rendered: on client navigation and for `ssr: false`. https://vike.dev/onAfterRenderClient */
      onAfterRenderClient?: ((pageContext: PageContextClient_) => void) | ImportString
      /** Qwik's own options. */
      qwik?: QwikOptions
    }
    interface ConfigResolved {
      Wrapper?: Component<any>[]
      Layout?: Component<any>[]
      Head?: Head[]
      bodyHtmlBegin?: HtmlInjection[]
      bodyHtmlEnd?: HtmlInjection[]
      headHtmlBegin?: HtmlInjection[]
      headHtmlEnd?: HtmlInjection[]
      bodyAttributes?: TagAttributes[]
      htmlAttributes?: TagAttributes[]
      rootAttributes?: TagAttributes[]
      onBeforeRenderHtml?: Function[]
      onAfterRenderHtml?: Function[]
      onBeforeRenderClient?: Function[]
      onAfterRenderClient?: Function[]
    }
  }
}

// Be able to reference them from within `namespace Vike`
type PageContext_ = PageContext
type PageContextServer_ = PageContextServer
type PageContextClient_ = PageContextClient

export type Head = JSXOutput | ((pageContext: PageContext_) => JSXOutput | Promise<JSXOutput>)
export type Viewport = 'responsive' | number | null
export type HtmlInjection = string | ((pageContext: PageContextServer) => string | Promise<string>)

export type QwikOptions = {
  /**
   * Qwik's preloader, which fetches the handlers a page may run while the browser is idle. Off by default: the browser
   * fetches a handler's code when it runs, e.g. on the user's first interaction.
   */
  preloader?: false | { ssrPreloads?: number; maxIdlePreloads?: number }
  /** Qwik's experimental features, passed to `qwikVite()`, e.g. `['each']`. */
  experimental?: string[]
}

type PickWithoutGetter<T, K extends keyof T> = {
  [P in K]: Exclude<T[P], Function>
}
/** What `useConfig()` and `<Config>` set. */
export type ConfigViaHook = PickWithoutGetter<
  Vike.Config,
  'title' | 'description' | 'image' | 'favicon' | 'lang' | 'viewport' | 'bodyAttributes' | 'htmlAttributes' | 'rootAttributes'
> & {
  /** Tags added to `<head>`. */
  Head?: JSXOutput
}
