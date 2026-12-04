import { useConfig } from 'vike-qwik/useConfig'

// A hook sets the head from what the page rendered
export function onAfterRenderClient() {
  useConfig()({ title: document.querySelector('h1')!.textContent! })
}
