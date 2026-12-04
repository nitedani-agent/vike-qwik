import { component$, useSignal } from '@qwik.dev/core'

export default component$(() => {
  const count = useSignal(0)
  return (
    <>
      <h1>Hello from Vike and Qwik</h1>
      <p>The page is server-rendered and resumes on the first click: no component runs, and Vike's router doesn't load, before it.</p>
      <button type="button" id="counter" onClick$={() => count.value++}>
        Counter {count.value}
      </button>
    </>
  )
})
