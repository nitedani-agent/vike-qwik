import { component$ } from '@qwik.dev/core'
import { usePageContext } from 'vike-qwik/usePageContext'

export default component$(() => {
  const { urlPathname } = usePageContext()
  return (
    <>
      <h1>HTML only</h1>
      <p>This page is static: the HTML of {urlPathname} has no script.</p>
      <a href="/">Home</a>
    </>
  )
})
