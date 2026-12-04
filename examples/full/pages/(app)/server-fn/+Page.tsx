import { component$, useSignal } from '@qwik.dev/core'
import { countTo, greet } from './functions'

export default component$(() => {
  const greeting = useSignal('')
  const counted = useSignal<number[]>([])
  return (
    <>
      <h1>Server functions</h1>
      <button
        type="button"
        id="greet"
        onClick$={async () => {
          const { message, visits, user } = await greet('Qwik')
          greeting.value = `${message} (visit ${visits}${user ? `, ${user}` : ''})`
        }}
      >
        Greet
      </button>
      <p id="greeting">{greeting.value}</p>
      <button
        type="button"
        id="count"
        onClick$={async () => {
          counted.value = []
          for await (const i of await countTo(3)) counted.value = [...counted.value, i]
        }}
      >
        Count to 3
      </button>
      <p id="counted">{counted.value.join(' ')}</p>
    </>
  )
})
