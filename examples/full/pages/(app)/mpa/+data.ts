export type Data = ReturnType<typeof data>

export function data() {
  return { description: 'Each link loads a new document' }
}
