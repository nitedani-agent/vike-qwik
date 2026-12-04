import { component$ } from '@qwik.dev/core'
import { usePageContext } from 'vike-qwik/usePageContext'

export default component$(() => {
  const { urlPathname } = usePageContext()
  return (
    <>
      <h1>HTML only</h1>
      <p>This page is static: the HTML of {urlPathname} has no script.</p>
      <p>A page with handlers has one with its state, e.g.:</p>
      <textarea readOnly dangerouslySetInnerHTML={'<script type="qwik/state">[...]</script>'} />
      <a href="/">Home</a>
    </>
  )
})
