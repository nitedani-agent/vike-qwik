import type { Config } from 'vike/types'

// Links load documents, and Vike's client loads to run +onHydrationEnd
export default {
  clientRouting: false,
  clientHooks: true,
  title: 'MPA with client hooks',
} satisfies Config
