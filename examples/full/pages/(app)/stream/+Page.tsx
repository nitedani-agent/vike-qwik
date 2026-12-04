import { component$, Resource, useResource$ } from '@qwik.dev/core'
import { Resolved } from './Resolved'

export default component$(() => {
  const slow = useResource$(() => new Promise<string>((resolve) => setTimeout(() => resolve('Resolved'), 1500)))
  return (
    <>
      <h1>Stream</h1>
      <p id="before">Sent before the resource resolves</p>
      <Resource value={slow} onPending={() => <p>Loading…</p>} onResolved={(value) => <Resolved value={value} />} />
    </>
  )
})
