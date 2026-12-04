# `vike-qwik`

[Qwik](https://qwik.dev) integration for [Vike](https://vike.dev).

## Features

- **Resumability**: a page's HTML carries its state, and the browser runs no component or handler until the user interacts with the page, except visibility-triggered work such as `useVisibleTask$()` and `<ClientOnly>`, which run once visible. Before that, a page loads Qwik's loader and a small stub of Vike's client.
- **Client routing**: Vike's router loads on the first link click or back/forward navigation. A `+Layout` keeps its state and context across navigation.
  - `navigate()` and `prefetch()` from `vike/client/router` load it too.
  - `clientRouting: false` loads each page as a new document and, unless `clientHooks: true` is set (e.g. for [`+onHydrationEnd`](https://vike.dev/onHydrationEnd)), leaves out Vike's client, as `clientHooks: false` does: a page has no script, unless a component has a handler. With `ssr: false`, Vike's client renders the page, without its router.
  - `ssr: false` renders the page only in the browser.
- **Components**: `+Page`, `+Layout` and `+Wrapper` are `component$()`s, rendering their content with `<Slot />`.
  - `usePageContext()`, `useData()` and `useConfig()` from `vike-qwik/usePageContext`, `/useData` and `/useConfig`, and `<Config>`, `<Head>` and `<ClientOnly>` from `vike-qwik/Config`, `/Head` and `/ClientOnly`, as in `vike-react`.
  - `usePageContext()` returns what the browser gets: `pageId`, `routeParams`, `data`, the URL, `is404`, `isErrorPage`, `abortReason` and what [`+passToClient`](https://vike.dev/passToClient) lists. Qwik may write what a component reads into the HTML, so nothing else reaches it.
- **`server$()`** from `vike-qwik/server`: a function that runs on the server, called from the browser.
  - `this` is the request's context: `request`, `headers`, `cookies` and `locals`, what your [`+middleware`](https://vike.dev/middleware) set (e.g. `user`).
    ```ts
    import { server$ } from 'vike-qwik/server'

    export const greet = server$(function (name: string) {
      const user = this.locals.user as { name: string } | null
      return `Hello ${name}${user ? `, ${user.name}` : ''}`
    })
    ```
  - An async generator streams its values to the browser. An `AbortSignal` as first argument cancels the call.
  - Its code and what it reads stay on the server: the browser's bundle has a stub calling it.
  - A call is a `POST` to the page's URL: a body over 1 MiB gets a 413, a cross-site call a 403. `guard()` doesn't protect it: check authorization in the function.
  - It needs a server, so a [prerendered](https://vike.dev/prerender) page can't call one.
- **`pageContext.cookies`**: `get(name)`, `getAll()`, `has(name)`, `set(name, value, options)` and `delete(name, options)`, in hooks such as `guard()` and `data()`, and as `this.cookies` in `server$()`.
- **Head settings**: [`+title`](https://vike.dev/title), [`+description`](https://vike.dev/description), [`+lang`](https://vike.dev/lang), [`+image`](https://vike.dev/image), [`+viewport`](https://vike.dev/viewport), [`+favicon`](https://vike.dev/favicon), [`+Head`](https://vike.dev/Head), [`+htmlAttributes`](https://vike.dev/htmlAttributes), [`+bodyAttributes`](https://vike.dev/bodyAttributes), [`+rootAttributes`](https://vike.dev/rootAttributes), [`+headHtmlBegin`](https://vike.dev/headHtmlBegin), [`+headHtmlEnd`](https://vike.dev/headHtmlEnd), [`+bodyHtmlBegin`](https://vike.dev/bodyHtmlBegin) and [`+bodyHtmlEnd`](https://vike.dev/bodyHtmlEnd), as in `vike-react`.
  - On a client navigation, `title`, `description` and `lang` change once the new page shows. A page that doesn't set `lang` gets `"en"`.
  - `+Head` returns plain tags: it renders to static HTML, without components.
- **Streaming**: with [`+stream`](https://vike.dev/stream), the HTML before a pending `useResource$()` arrives before it resolves. A `useConfig()` title set after that is applied by a script at the end.
- **CSP**: with [`+csp`](https://vike.dev/csp), Qwik's scripts get the nonce.
- `+qwik` takes Qwik's `preloader` and `experimental` options.

## Usage

```bash
pnpm add vike-qwik @qwik.dev/core vike vite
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

It supports `@qwik.dev/core` `2.0.0-rc.5`, Vike 0.4.271+ and Vite 8.4.1+. A `+Page` file exports only its page: put its other components in their own files.

## Examples

- [examples/minimal/](examples/minimal/): a page and a counter.
- [examples/full/](examples/full/): each feature above, with its end-to-end tests. `pnpm dev`, `pnpm preview` and `pnpm preview:static` (prerendered).
