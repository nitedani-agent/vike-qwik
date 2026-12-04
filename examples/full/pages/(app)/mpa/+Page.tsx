import { component$, useSignal } from '@qwik.dev/core'

export default component$(() => {
  const count = useSignal(0)
  return (
    <>
      <h1>Multi-page app</h1>
      <button type="button" id="counter" onClick$={() => count.value++}>
        Counter {count.value}
      </button>
    </>
  )
})
