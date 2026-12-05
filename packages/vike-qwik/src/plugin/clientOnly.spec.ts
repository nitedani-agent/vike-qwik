import { expect, test } from 'vitest'
import { removeImports, transformClientOnly } from './clientOnly.js'

test('the children of a renamed or namespaced <ClientOnly> become client$(), keeping their lines', () => {
  const code = `import { ClientOnly as CO } from 'vike-qwik/ClientOnly'
import * as NS from 'vike-qwik/ClientOnly'
import Map from './Map'
export default () => <><CO fallback={<p>Loading…</p>}>
  <Map />
</CO><NS.ClientOnly>text {x}</NS.ClientOnly></>`
  expect(transformClientOnly(code, '/pages/+Page.tsx?v=1')).toEqual({
    code: `import { ClientOnly as CO } from 'vike-qwik/ClientOnly'
import * as NS from 'vike-qwik/ClientOnly'; import { client$ } from 'vike-qwik/ClientOnly';
import Map from './Map'
export default () => <><CO fallback={<p>Loading…</p>} _render$={client$(() => <>
  <Map />
</>)} /><NS.ClientOnly _render$={client$(() => <>text {x}</>)} /></>`,
    clientOnlyImports: new Set(['./Map']),
  })
})

test('nested <ClientOnly>, children={...}, and a file declaring client$', () => {
  const code = `import { ClientOnly } from 'vike-qwik/ClientOnly'
const client$ = 1
export default () => <><ClientOnly><A /><ClientOnly><B /></ClientOnly></ClientOnly><ClientOnly children={<C />} /><ClientOnly>
</ClientOnly></>`
  expect(transformClientOnly(code, 'Page.tsx')?.code).toBe(`import { ClientOnly } from 'vike-qwik/ClientOnly'; import { client$ as client1$ } from 'vike-qwik/ClientOnly';
const client$ = 1
export default () => <><ClientOnly _render$={client1$(() => <><A /><ClientOnly _render$={client1$(() => <><B /></>)} /></>)} /><ClientOnly _render$={client1$(() => <C />)} /><ClientOnly>
</ClientOnly></>`)
})

test('only the imports whose bindings no code outside <ClientOnly> uses are client-only', () => {
  const code = `import { ClientOnly } from 'vike-qwik/ClientOnly'
import { A } from './A'
import { B, shared } from './B'
import { C } from './C'
import './D'
import { D } from './D'
import { type E } from './E'
export { C }
export default () => <ClientOnly fallback={shared}><A /><B /><C /><D />{e as E}</ClientOnly>`
  expect(transformClientOnly(code, 'Page.tsx')?.clientOnlyImports).toEqual(new Set(['./A']))
  expect(transformClientOnly(code.replace('ClientOnly }', 'Other }'), 'Page.tsx')).toBe(undefined)
})

test('a property, label, attribute or type named as an import reads no binding of it, nor does an unread import', () => {
  const code = `import { ClientOnly } from 'vike-qwik/ClientOnly'
import { A } from './A'
import { B } from './B'
import { unused } from './unused'
type T = typeof A | { A: string }
class K { A = 1; static A() {} }
const labels = { A: 'Widget' }
A: for (;;) break A
export default () => <><h1 A="x">{labels.A}</h1><ClientOnly><A />{B}</ClientOnly>{{ B }}</>`
  expect(transformClientOnly(code, 'Page.tsx')?.clientOnlyImports).toEqual(new Set(['./A']))
})

test('a local binding shadowing <ClientOnly> or an import is neither', () => {
  const code = `import { ClientOnly as Deferred } from 'vike-qwik/ClientOnly'
import { Shell } from './Shell'
import { A } from './A'
import { B } from './B'
function local(A) {
  const Deferred = Shell
  return <Deferred><A /></Deferred>
}
const f = ({ B } = {}) => { { var Deferred } return <Deferred>{B}</Deferred> }
try {} catch ({ Deferred }) { <Deferred>x</Deferred> }
export default () => <Deferred><A /><B /></Deferred>`
  const result = transformClientOnly(code, 'Page.tsx')
  expect(result?.code.split('\n').slice(4).join('\n')).toBe(`function local(A) {
  const Deferred = Shell
  return <Deferred><A /></Deferred>
}
const f = ({ B } = {}) => { { var Deferred } return <Deferred>{B}</Deferred> }
try {} catch ({ Deferred }) { <Deferred>x</Deferred> }
export default () => <Deferred _render$={client$(() => <><A /><B /></>)} />`)
  expect(result?.clientOnlyImports).toEqual(new Set(['./A', './B']))
})

test('removeImports() removes only the side-effect imports of the given modules', () => {
  const code = `import "./A";
import "./B";
import { x } from "./A";
x();`
  expect(removeImports(code, 'Page.tsx', new Set(['./A']))).toBe(`
import "./B";
import { x } from "./A";
x();`)
})
