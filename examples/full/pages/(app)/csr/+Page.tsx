import { component$, useContext, useSignal } from '@qwik.dev/core'
import { usePageContext } from 'vike-qwik/usePageContext'
import { LayoutCount } from '../../../components/layoutCount'

export default component$(() => {
  const count = useSignal(0)
  const layoutCount = useContext(LayoutCount)
  const pageContext = usePageContext()
  return (
    <>
      <h1>Rendered in the browser at {pageContext.urlPathname}</h1>
      <p id="shared">The layout counter, read by the page: {layoutCount.value}</p>
      <button type="button" id="counter" onClick$={() => count.value++}>
        Counter {count.value}
      </button>
    </>
  )
})
