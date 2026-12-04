import { component$ } from '@qwik.dev/core'

// Evaluating this module on the server would throw: it reads `window` as it loads
const width = window.innerWidth

export const BrowserOnly = component$(() => <p id="browser-only">Rendered in a window {width > 0 ? 'with' : 'without'} a width</p>)
