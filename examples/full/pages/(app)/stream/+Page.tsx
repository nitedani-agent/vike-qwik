import { component$, isServer, Resource, useResource$ } from '@qwik.dev/core'
import { usePageContext } from 'vike-qwik/usePageContext'
import { hold } from './latch'
import { Resolved } from './Resolved'

export default component$(() => {
  const isHeld = isServer && 'held' in usePageContext().urlParsed.search
  const slow = useResource$(async () => {
    await (isHeld ? hold() : new Promise((resolve) => setTimeout(resolve, 1500)))
    return 'Resolved'
  })
  return (
    <>
      <h1>Stream</h1>
      <p id="before">Sent before the resource resolves</p>
      <Resource value={slow} onPending={() => <p>Loading…</p>} onResolved={(value) => <Resolved value={value} />} />
    </>
  )
})
