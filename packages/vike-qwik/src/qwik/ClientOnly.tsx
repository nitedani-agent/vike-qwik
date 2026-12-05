import { component$, implicit$FirstArg, useSignal, useVisibleTask$, type JSXNode, type JSXOutput, type QRL, type Signal } from '@qwik.dev/core'

/**
 * Render `fallback` on the server, and `children` in the browser once the component is visible.
 * The server never evaluates the children, nor the modules only they import.
 * Import ClientOnly directly from 'vike-qwik/ClientOnly':
 *
 * ```tsx
 * <ClientOnly fallback={<p>Loading map…</p>}>
 *   <Map />
 * </ClientOnly>
 * ```
 */
export const ClientOnly = component$<{ fallback?: JSXOutput; _render$?: QRL<() => JSXOutput | Promise<JSXOutput>> }>((props) => {
  // vike-qwik's Vite plugin makes the children _render$
  const render$ = props._render$
  if (!render$) throw new Error("[vike-qwik] <ClientOnly> has no children: give it children in a JSX file of your app's")
  const visible = useSignal(false)
  if (!visible.value) return <Fallback visible={visible} fallback={props.fallback} />
  // A new QRL, holding the children's new captured values, re-renders ClientOnly
  return <>{render$()}</>
})

// Qwik observes the element a component renders: the children may render none, and the fallback may be text or a component
const Fallback = component$<{ visible: Signal<boolean>; fallback?: JSXOutput }>((props) => {
  useVisibleTask$(() => {
    props.visible.value = true
  })
  return typeof (props.fallback as JSXNode | undefined)?.type === 'string' ? props.fallback : <span>{props.fallback}</span>
})

/** @internal */
export const childrenQrl = <T,>(qrl: QRL<T>): QRL<T> => qrl
/** @internal */
export const children$ = implicit$FirstArg(childrenQrl)
