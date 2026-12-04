import { component$, useContext, useSignal, useStylesScoped$ } from '@qwik.dev/core'
import { navigate, prefetch } from 'vike/client/router'
import { LayoutCount } from '../../../components/layoutCount'

export default component$(() => {
  const count = useSignal(0)
  const prefetched = useSignal(false)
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
      <button
        type="button"
        id="prefetch"
        onClick$={async () => {
          await prefetch('/about')
          prefetched.value = true
        }}
      >
        {prefetched.value ? 'Prefetched /about' : 'Prefetch /about'}
      </button>
      <a href="/about" id="about-link" onClick$={() => console.log('[analytics] Clicked the link to /about')}>
        <span>Read about vike-qwik</span>
      </a>
    </>
  )
})
