import type { JSXOutput } from '@qwik.dev/core'
import { useConfig } from './useConfig.js'

/**
 * Add tags to the page's `<head>` from a component, like `+Head`: `<Head><meta name="robots" content="noindex" /></Head>`.
 * The tags go into the HTML; client navigation doesn't add them.
 *
 * https://vike.dev/Head
 */
export function Head(props: { children?: JSXOutput }): null {
  useConfig()({ Head: props.children })
  return null
}
