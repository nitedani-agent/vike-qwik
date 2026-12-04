import { component$, Resource, useResource$, useSignal } from '@qwik.dev/core'
import { countdown, countThenFail, countTo, getUserName, getVisits, greet } from './functions'

export default component$(() => {
  const greeting = useSignal('')
  const counted = useSignal<number[]>([])
  const countedDown = useSignal('')
  // Rendered on the server: each call is a direct one, with the page's request
  const welcome = useResource$(async () => `${(await getUserName()) ?? 'Guest'}, ${await getVisits()} visits`)
  return (
    <>
      <h1>Server functions</h1>
      <Resource value={welcome} onResolved={(text) => <p id="welcome">Welcome, {text}</p>} />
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
      {[3, 11].map((from) => (
        <button
          key={from}
          type="button"
          id={`countdown-${from}`}
          onClick$={async () => {
            countedDown.value = ''
            try {
              for await (const i of await countdown(from)) countedDown.value += `${i} `
            } catch (err) {
              countedDown.value = String(err)
            }
          }}
        >
          Count down from {from}
        </button>
      ))}
      <button
        type="button"
        id="count-then-fail"
        onClick$={async () => {
          countedDown.value = ''
          try {
            for await (const i of await countThenFail()) countedDown.value += `${i} `
          } catch (err) {
            countedDown.value += String(err)
          }
        }}
      >
        Count, then fail
      </button>
      <p id="counted-down">{countedDown.value}</p>
    </>
  )
})
