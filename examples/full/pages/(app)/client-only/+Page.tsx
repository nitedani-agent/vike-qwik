import { component$ } from '@qwik.dev/core'
import { ClientOnly } from 'vike-qwik/ClientOnly'

export default component$(() => (
  <>
    <h1>Client only</h1>
    <ClientOnly
      fallback={<p id="fallback">Loading the browser-only widget…</p>}
      render$={async () => {
        const { BrowserOnly } = await import('./BrowserOnly')
        return <BrowserOnly />
      }}
    />
  </>
))
