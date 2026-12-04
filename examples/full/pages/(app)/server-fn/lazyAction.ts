import { server$ } from 'vike-qwik/server'

// Imported only by a click handler: the page's server-rendered code never imports it
export const lazyAction = server$(function (name: string) {
  return `Hello ${name}, from a lazily imported function`
})
