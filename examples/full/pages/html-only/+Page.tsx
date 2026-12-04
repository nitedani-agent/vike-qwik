import { component$ } from '@qwik.dev/core'

export default component$(() => (
  <>
    <h1>HTML only</h1>
    <p>This page is static: its HTML has no script.</p>
    <a href="/">Home</a>
  </>
))
