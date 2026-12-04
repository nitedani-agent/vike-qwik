import { createContextId, type Signal } from '@qwik.dev/core'

/** The layout's counter, which the pages read through Qwik's context */
export const LayoutCount = createContextId<Signal<number>>('example.layout-count')
