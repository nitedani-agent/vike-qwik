import type { Config } from 'vike/types'

// Links load documents. Vike loads only a stub of its client, which clientHooks: false leaves out too, see /html-only
export default {
  clientRouting: false,
  title: 'MPA',
} satisfies Config
