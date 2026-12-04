import { component$, useSignal } from '@qwik.dev/core'
import { usePageContext } from 'vike-qwik/usePageContext'
import { Details } from './Details'

export default component$(() => {
  const { urlPathname } = usePageContext()
  const count = useSignal(0)
  const showDetails = useSignal(false)
  // Read here, the count renders the component again on each click
  const clicks = count.value === 1 ? '1 click' : `${count.value} clicks`
  return (
    <>
      <h1>Multi-page app</h1>
      <button type="button" id="counter" onClick$={() => count.value++}>
        Counter {count.value}
      </button>
      <p id="clicks">
        {clicks} on {urlPathname}
      </p>
      <button type="button" id="show-details" onClick$={() => (showDetails.value = true)}>
        Details
      </button>
      {showDetails.value && <Details />}
    </>
  )
})
