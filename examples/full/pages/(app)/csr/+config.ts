import type { Config } from 'vike/types'

export default {
  ssr: false,
  // vike-qwik's default, set here too
  clientRouting: true,
  title: 'Client-side rendered',
  // Ignored with ssr: false: the server sends an empty root
  stream: true,
} satisfies Config
