import { render } from 'vike/abort'

export function guard() {
  throw render(403, 'Only admins can see this page')
}
