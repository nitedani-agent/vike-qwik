import type { Config } from 'vike/types'

// Rendered in the browser, and links load documents
export default {
  ssr: false,
  clientRouting: false,
  title: 'Client-side rendered MPA',
} satisfies Config
