import type { Config } from 'vike/types'

export default {
  // Only this page's context has it: the browser gets it on client navigation too
  passToClient: ['_moviesSource'],
} satisfies Config
