import { component$, Slot, useContextProvider, useSignal } from '@qwik.dev/core'
import { LayoutCount } from '../../components/layoutCount'
import './Layout.css'

export default component$(() => {
  const count = useSignal(0)
  useContextProvider(LayoutCount, count)
  return (
    <div id="layout">
      <nav>
        <a href="/">Home</a> <a href="/about">About</a> <a href="/data">Data</a> <a href="/head">Head</a>{' '}
        <a href="/no-description">No description</a> <a href="/untitled">Untitled</a> <a href="/stream">Stream</a> <a href="/csr">Client-side rendered</a>{' '}
        <a href="/mpa">MPA</a> <a href="/html-only">HTML only</a> <a href="/client-only">Client only</a>{' '}
        <a href="/server-fn">Server functions</a>
        <button type="button" id="layout-counter" onClick$={() => count.value++}>
          Layout counter {count.value}
        </button>
      </nav>
      <main>
        <Slot />
      </main>
      <footer>
        <a href="/about" id="about-link" onClick$={() => console.log('[analytics] Clicked the link to /about')}>
          <span>Read about vike-qwik</span>
        </a>
      </footer>
    </div>
  )
})
