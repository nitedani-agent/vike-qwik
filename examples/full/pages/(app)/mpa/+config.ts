import type { Config } from 'vike/types'

// Links load documents: no Vike client code runs on this page
export default {
  clientRouting: false,
  title: 'MPA',
} satisfies Config
