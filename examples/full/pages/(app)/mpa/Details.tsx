import { component$ } from '@qwik.dev/core'
import { useData } from 'vike-qwik/useData'
import { usePageContext } from 'vike-qwik/usePageContext'
import type { Data } from './+data'

// First rendered in the browser, on a click
export const Details = component$(() => {
  const { urlPathname } = usePageContext()
  return (
    <p id="details">
      {useData<Data>().description}, e.g. {urlPathname}
    </p>
  )
})
