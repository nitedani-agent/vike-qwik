import { component$ } from '@qwik.dev/core'
import { useConfig } from 'vike-qwik/useConfig'

export const Resolved = component$<{ value: string }>((props) => {
  // The <head> is sent by now: the title changes with a script after the page
  useConfig()({ title: 'Stream resolved' })
  return <p id="resolved">{props.value}</p>
})
