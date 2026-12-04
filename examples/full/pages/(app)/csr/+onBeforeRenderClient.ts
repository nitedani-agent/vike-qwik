import { useConfig } from 'vike-qwik/useConfig'

// A hook sets the head too, here from what only the browser knows
export function onBeforeRenderClient() {
  useConfig()({ lang: navigator.language })
}
