import { component$, useSignal } from '@qwik.dev/core'
import { ClientOnly } from 'vike-qwik/ClientOnly'
import { BrowserOnly } from './BrowserOnly'

export default component$(() => {
  const count = useSignal(0)
  const doubled = count.value * 2
  return (
    <>
      <h1>Client only</h1>
      <button type="button" id="client-only-counter" onClick$={() => count.value++}>
        Increment
      </button>
      <ClientOnly fallback={<p id="fallback">Loading the browser-only widget…</p>}>
        <BrowserOnly count={count.value} doubled={doubled} />
      </ClientOnly>
    </>
  )
})
