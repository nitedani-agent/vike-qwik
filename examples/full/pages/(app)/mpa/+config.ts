import type { Config } from 'vike/types'

// Links load documents, and Vike's client doesn't load: the page loads only Qwik's loader, for its handlers
export default {
  clientRouting: false,
  title: 'MPA',
} satisfies Config
