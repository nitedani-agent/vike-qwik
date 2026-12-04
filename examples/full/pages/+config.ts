import type { Config } from 'vike/types'
import vikeQwik from 'vike-qwik/config'

export default {
  extends: [vikeQwik],
  title: 'Vike + Qwik',
  description: 'A demo of Vike with Qwik',
  favicon: '/favicon.svg',
  // Every page's HTML has them
  htmlAttributes: { 'data-html': '' },
  bodyAttributes: { 'data-body': '', 'data-quoted': '"><b>&amp;' },
  rootAttributes: { 'data-root': '' },
  headHtmlBegin: '<!-- headHtmlBegin -->',
  headHtmlEnd: '<!-- headHtmlEnd -->',
  bodyHtmlBegin: '<!-- bodyHtmlBegin -->',
  bodyHtmlEnd: '<!-- bodyHtmlEnd -->',
  // Only the user's name reaches the browser, not their session token, see +middleware
  passToClient: ['user.name'],
} satisfies Config
