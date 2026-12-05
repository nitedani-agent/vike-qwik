import { component$ } from '@qwik.dev/core'

// Evaluating this module on the server would throw: it reads `window` as it loads
const origin = window.location.origin

export const BrowserOnly = component$<{ count: number }>((props) => (
  <p id="browser-only">
    Rendered at {origin}, count {props.count}
  </p>
))
