import { component$, implicit$FirstArg, useSignal, useVisibleTask$, type JSXOutput, type QRL, type Signal } from '@qwik.dev/core'
import { componentQrl } from '@qwik.dev/core/internal'

/**
 * Render `fallback` on the server, and `children` in the browser once the component is visible.
 * The server never evaluates the children, nor the modules only they import:
 *
 * ```tsx
 * <ClientOnly fallback={<p>Loading map…</p>}>
 *   <Map />
 * </ClientOnly>
 * ```
 */
export const ClientOnly = component$<{ fallback?: JSXOutput; _render$?: QRL<() => JSXOutput> }>((props) => {
  // vike-qwik's Vite plugin makes the children _render$
  const render$ = props._render$
  if (!render$) throw new Error("[vike-qwik] <ClientOnly> has no children: give it children in a JSX file of your app's")
  const visible = useSignal(false)
  if (!visible.value) return <Fallback visible={visible} fallback={props.fallback} />
  const Children = componentQrl(render$)
  // Qwik re-renders a component with a new QRL, holding the children's new captured values, only when its props change
  return <Children render={render$} />
})

// Qwik observes the element a component renders: the children may render none
const Fallback = component$<{ visible: Signal<boolean>; fallback?: JSXOutput }>((props) => {
  useVisibleTask$(() => {
    props.visible.value = true
  })
  return <>{props.fallback}</>
})

/** @internal Qwik's optimizer removes the server's client$() functions */
export const clientQrl = <T,>(qrl: QRL<T>): QRL<T> => qrl
/** @internal */
export const client$ = implicit$FirstArg(clientQrl)
