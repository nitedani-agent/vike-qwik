# `vike-qwik`

[Qwik](https://qwik.dev) integration for [Vike](https://vike.dev).

## Usage

```bash
pnpm add vike-qwik @qwik.dev/core@2.0.0-rc.5 vike vite
```

```ts
// pages/+config.ts
import type { Config } from 'vike/types'
import vikeQwik from 'vike-qwik/config'

export default {
  extends: [vikeQwik],
} satisfies Config
```

```tsx
// pages/index/+Page.tsx
import { component$, useSignal } from '@qwik.dev/core'

export default component$(() => {
  const count = useSignal(0)
  return <button onClick$={() => count.value++}>Counter {count.value}</button>
})
```

A `+Page` file exports only its page: put its other components in their own files.

For TypeScript, set Qwik's JSX in `tsconfig.json`:

```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "@qwik.dev/core"
  }
}
```

Run `pnpm vike dev` and open http://localhost:3000. You don't need a `vite.config.ts`.

It supports `@qwik.dev/core` `2.0.0-rc.5`, Vike 0.4.271+ and Vite 8.4.1+.

## Features

- **Resumability**: a server-rendered page resumes in the browser without hydrating its components. A component's code runs when the user interacts with it.
  - Qwik can still run client work at startup, e.g. a `useVisibleTask$()` with `strategy: 'document-ready'`. By default, `useVisibleTask$()` waits until its element is visible, and so does `<ClientOnly>`.
- **Client routing**: on a server-rendered page, Vike's router loads on the first link click, back/forward navigation, or import of `vike/client/router` (for `navigate()` or `prefetch()`). Until then, Vike loads only the small part of its client that starts the router. A `+Layout` keeps its state and context across navigation.
  - `clientRouting: false` loads each page as a new document. A server-rendered page then loads Vike's client only with `clientHooks: true`, e.g. for [`+onHydrationEnd`](https://vike.dev/onHydrationEnd).
  - `clientHooks: false` leaves out Vike's client. A page without Vike's client has no script, unless a component has a handler.
  - `ssr: false` renders the page only in the browser, with Vike's client, so it can't be combined with `clientHooks: false`.
- **Components**: `+Page`, `+Layout` and `+Wrapper` are `component$()`s. A `+Layout` or `+Wrapper` renders its content with `<Slot />`.
  - `usePageContext()`, `useData()` and `useConfig()` from `vike-qwik/usePageContext`, `vike-qwik/useData` and `vike-qwik/useConfig`, and `<Config>`, `<Head>` and `<ClientOnly>` from `vike-qwik/Config`, `vike-qwik/Head` and `vike-qwik/ClientOnly`, as in `vike-react`.
  - `usePageContext()` returns what the browser gets: `pageId`, `routeParams`, `data`, the URL, `is404`, `isErrorPage`, `abortReason` and what [`+passToClient`](https://vike.dev/passToClient) lists. Qwik may write the values a component reads into the HTML, so `usePageContext()` returns no other value.
- **`server$()`** from `vike-qwik/server`: a function that runs on the server, called from the browser.
  - In the function, `this` is the request's context: `request`, `headers`, `cookies`, and `locals`, which holds what your [`+middleware`](https://vike.dev/middleware) returns (e.g. `user`).
    ```ts
    // pages/index/functions.ts
    import { server$ } from 'vike-qwik/server'

    export const greet = server$(function (name: string) {
      const user = this.locals.user as { name: string } | null
      return `Hello ${name}${user ? `, ${user.name}` : ''}`
    })
    ```
    ```tsx
    // pages/index/+Page.tsx
    import { component$, useSignal } from '@qwik.dev/core'
    import { greet } from './functions'

    export default component$(() => {
      const greeting = useSignal('')
      return (
        <>
          <button onClick$={async () => (greeting.value = await greet('Qwik'))}>Greet</button>
          <p>{greeting.value}</p>
        </>
      )
    })
    ```
  - An async generator streams its values to the browser. An `AbortSignal` as first argument cancels the call.
  - Its code and what it reads stay on the server: the browser's bundle has a stub calling it.
  - A call is a `POST` to the page's URL: a body over 1 MiB gets a 413, a cross-site call a 403. `guard()` doesn't protect it: check authorization in the function.
  - A call from the browser needs a server, so a [prerendered](https://vike.dev/prerender) page on a static host can't make one. A call on the server while the page renders runs while prerendering too.
- **`pageContext.cookies`**: `get(name)`, `getAll()`, `has(name)`, `set(name, value, options)` and `delete(name, options)`, in server hooks such as `guard()` and `data()`, and as `this.cookies` in `server$()`. While prerendering, which has no request, it reads no cookie, and `set()` and `delete()` throw.
- **Head settings**: [`+title`](https://vike.dev/title), [`+description`](https://vike.dev/description), [`+lang`](https://vike.dev/lang), [`+image`](https://vike.dev/image), [`+viewport`](https://vike.dev/viewport), [`+favicon`](https://vike.dev/favicon), [`+Head`](https://vike.dev/Head), [`+htmlAttributes`](https://vike.dev/htmlAttributes), [`+bodyAttributes`](https://vike.dev/bodyAttributes), [`+rootAttributes`](https://vike.dev/rootAttributes), [`+headHtmlBegin`](https://vike.dev/headHtmlBegin), [`+headHtmlEnd`](https://vike.dev/headHtmlEnd), [`+bodyHtmlBegin`](https://vike.dev/bodyHtmlBegin) and [`+bodyHtmlEnd`](https://vike.dev/bodyHtmlEnd), as in `vike-react`.
  - On a client navigation, `title`, `description` and `lang` change once the new page shows. As on a first load, a page without a title or description has none, and a page without `lang` gets `"en"`.
  - `+Head` is a plain function returning tags or direct JSX (not a `component$()`): it renders to static HTML.
- **Streaming**: with [`+stream`](https://vike.dev/stream), the browser gets the HTML above a pending `useResource$()` while the resource loads. If `useConfig()` sets the title after the `<head>` is sent, a script at the end of the HTML applies it. It applies to server-rendered pages: with `ssr: false`, the server sends an empty root, and `+onAfterRenderHtml` gets neither `pageHtmlString` nor `pageHtmlStream`.
- **CSP**: with [`+csp`](https://vike.dev/csp), Qwik's scripts get the nonce.
- `+qwik` takes Qwik's `preloader` and `experimental` options.

## Examples

- [examples/minimal/](https://github.com/nitedani/vike-qwik/tree/main/examples/minimal): a page and a counter.
- [examples/full/](https://github.com/nitedani/vike-qwik/tree/main/examples/full): routing, data, head settings, streaming, `<ClientOnly>`, CSP, `server$()`, cookies and prerendering, with end-to-end tests. `pnpm dev` and `pnpm preview` run them on a server; `pnpm preview:static` serves the prerendered pages as a static host would, without `server$()` calls or HTTP streaming.
