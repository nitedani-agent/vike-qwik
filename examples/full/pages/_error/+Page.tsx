import { component$ } from '@qwik.dev/core'
import { usePageContext } from 'vike-qwik/usePageContext'

export default component$(() => {
  const pageContext = usePageContext()
  return (
    <>
      <h1>{pageContext.is404 ? 'Page not found' : 'Something went wrong'}</h1>
      {typeof pageContext.abortReason === 'string' && <p id="abort-reason">{pageContext.abortReason}</p>}
      <a href="/">Home</a>
    </>
  )
})
