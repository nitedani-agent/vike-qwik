import type { Config } from 'vike/types'

export default {
  csp: { nonce: true },
  title: 'CSP',
  // A nonce is per request
  prerender: false,
} satisfies Config
