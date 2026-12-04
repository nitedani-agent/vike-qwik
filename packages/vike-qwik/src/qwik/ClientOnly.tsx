import { component$, noSerialize, useSignal, useVisibleTask$, type JSXOutput, type NoSerialize, type QRL } from '@qwik.dev/core'

/**
 * Render `fallback` on the server, and what `render$` returns in the browser once the component is visible.
 * A module that only runs in the browser is imported inside `render$`, so the server never evaluates it:
 *
 * ```tsx
 * <ClientOnly fallback={<p>Loading map…</p>} render$={async () => {
 *   const { Map } = await import('./Map')
 *   return <Map />
 * }} />
 * ```
 */
export const ClientOnly = component$<{ fallback?: JSXOutput; render$: QRL<() => JSXOutput | Promise<JSXOutput>> }>((props) => {
  const rendered = useSignal<NoSerialize<{ jsx: JSXOutput }>>()
  useVisibleTask$(async () => {
    rendered.value = noSerialize({ jsx: await props.render$() })
  })
  return <>{rendered.value ? rendered.value.jsx : props.fallback}</>
})
