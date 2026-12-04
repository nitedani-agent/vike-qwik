import { component$, useContext, useSignal, useStylesScoped$ } from '@qwik.dev/core'
import { navigate } from 'vike/client/router'
import { LayoutCount } from '../../../components/layoutCount'

export default component$(() => {
  const count = useSignal(0)
  const layoutCount = useContext(LayoutCount)
  useStylesScoped$('h1 { color: rgb(10, 20, 30); }')
  return (
    <>
      <h1>Welcome</h1>
      <p id="shared">The layout counter, read by the page: {layoutCount.value}</p>
      <button type="button" id="counter" onClick$={() => count.value++}>
        Counter {count.value}
      </button>
      <button
        type="button"
        id="navigate"
        onClick$={async () => {
          await navigate('/about')
        }}
      >
        Go to /about with navigate()
      </button>
    </>
  )
})
