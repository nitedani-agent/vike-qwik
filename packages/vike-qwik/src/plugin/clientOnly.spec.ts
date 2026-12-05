import { expect, test } from 'vitest'
import { transformClientOnly } from './clientOnly.js'

// The modules the transformed code imports with import()
const imported = (code: string | undefined) => [...(code ?? '').matchAll(/import\(("[^"]+")\)/g)].map((match) => JSON.parse(match[1]!))

test('the children of a renamed or namespaced <ClientOnly> become children$(), keeping their lines', () => {
  const code = `import { ClientOnly as CO } from 'vike-qwik/ClientOnly'
import * as NS from 'vike-qwik/ClientOnly'
import Map from './Map'
export default () => <><CO fallback={<p>Loading…</p>}>
  <Map />
</CO><NS.ClientOnly>text {x}</NS.ClientOnly></>`
  expect(transformClientOnly(code, '/pages/+Page.tsx?v=1')).toBe(`import { ClientOnly as CO } from 'vike-qwik/ClientOnly'
import * as NS from 'vike-qwik/ClientOnly'; import { children$ } from 'vike-qwik/ClientOnly';

export default () => <><CO fallback={<p>Loading…</p>} _render$={children$(async () => { const [{ "default": Map }] = await Promise.all([import("./Map")]); return <>
  <Map />
</> })} /><NS.ClientOnly _render$={children$(() => <>text {x}</>)} /></>`)
})

test('nested <ClientOnly>, children={...}, and a file declaring children$', () => {
  const code = `import { ClientOnly } from 'vike-qwik/ClientOnly'
const children$ = 1
export default () => <><ClientOnly><A /><ClientOnly><B /></ClientOnly></ClientOnly><ClientOnly children={<C />} /><ClientOnly>
</ClientOnly></>`
  expect(transformClientOnly(code, 'Page.tsx')).toBe(`import { ClientOnly } from 'vike-qwik/ClientOnly'; import { children$ as children1$ } from 'vike-qwik/ClientOnly';
const children$ = 1
export default () => <><ClientOnly _render$={children1$(() => <><A /><ClientOnly _render$={children1$(() => <><B /></>)} /></>)} /><ClientOnly _render$={children1$(() => <C />)} /><ClientOnly>
</ClientOnly></>`)
})

test('the innermost <ClientOnly> around a use imports it: default, named, renamed and namespace imports', () => {
  const code = `import { ClientOnly } from 'vike-qwik/ClientOnly'
import Map, { Pin as P } from './Map'
import * as geo from './geo'
import { Outer } from './Outer'
export default () => <ClientOnly><Outer /><ClientOnly children={<Map><P at={geo.x} /></Map>} /></ClientOnly>`
  expect(transformClientOnly(code, 'Page.tsx')).toBe(`import { ClientOnly } from 'vike-qwik/ClientOnly'; import { children$ } from 'vike-qwik/ClientOnly';



export default () => <ClientOnly _render$={children$(async () => { const [{ Outer }] = await Promise.all([import("./Outer")]); return <><Outer /><ClientOnly _render$={children$(async () => { const [{ "default": Map, "Pin": P }, geo] = await Promise.all([import("./Map"), import("./geo")]); return <Map><P at={geo.x} /></Map> })} /></> })} />`)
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
  expect(imported(transformClientOnly(code, 'Page.tsx'))).toEqual(['./A'])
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
  const result = transformClientOnly(code, 'Page.tsx')
  expect(imported(result)).toEqual(['./A'])
  expect(result).toContain(`import { unused } from './unused'`)
})

test('an enum or namespace reads its initializers at runtime, unlike its member names and a type query', () => {
  const code = `import { ClientOnly } from 'vike-qwik/ClientOnly'
import { OK } from './codes'
import { CREATED } from './created'
import { OnlyClient } from './OnlyClient'
enum HttpStatus { OnlyClient = OK }
namespace Codes { export const created = CREATED }
type T = typeof OnlyClient | typeof Codes
export default () => <ClientOnly><OnlyClient />{OK}{CREATED}{HttpStatus.OnlyClient}{Codes.created}</ClientOnly>`
  expect(imported(transformClientOnly(code, 'Page.tsx'))).toEqual(['./OnlyClient'])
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
  expect(transformClientOnly(code, 'Page.tsx')?.split('\n').slice(2).join('\n')).toBe(`

function local(A) {
  const Deferred = Shell
  return <Deferred><A /></Deferred>
}
const f = ({ B } = {}) => { { var Deferred } return <Deferred>{B}</Deferred> }
try {} catch ({ Deferred }) { <Deferred>x</Deferred> }
export default () => <Deferred _render$={children$(async () => { const [{ A }, { B }] = await Promise.all([import("./A"), import("./B")]); return <><A /><B /></> })} />`)
})
