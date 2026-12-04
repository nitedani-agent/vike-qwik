import type { Config } from 'vike/types'

// No JavaScript: no Vike client code, and the page has no handler, so no Qwik loader either
export default {
  clientHooks: false,
  title: 'HTML only',
} satisfies Config
