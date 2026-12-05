// <ClientOnly>'s children become a QRL only the browser calls, which imports the modules only the children use
export { clientOnly, transformClientOnly }

import { parseSync, type Plugin } from 'vite'

const SOURCE = 'vike-qwik/ClientOnly'
const SCRIPT = /\.[cm]?[jt]sx?$/

type Node = { type: string; start: number; end: number; [key: string]: any }
type Edit = { start: number; end: number; text: string }

function clientOnly(): Plugin {
  return {
    name: 'vike-qwik:client-only',
    // Before Qwik's optimizer
    enforce: 'pre',
    transform(code, id) {
      const result = transformClientOnly(code, id)
      if (result) return { code: result, map: null }
    },
  }
}

/**
 * Makes `<ClientOnly>children</ClientOnly>` `<ClientOnly _render$={children$(() => <>children</>)} />`.
 * The imports only the children use move into the QRL, as `import()`: Vite then loads their CSS with them, and the server's module graph has them for HMR.
 */
function transformClientOnly(code: string, id: string): string | undefined {
  const filename = id.split('?')[0]!
  if (!SCRIPT.test(filename) || !code.includes(SOURCE)) return
  const { program, errors } = parseSync(filename, code)
  if (errors.length) return

  const names = new Set<string>()
  const namespaces = new Set<string>()
  let importEnd = -1
  for (const node of program.body as Node[]) {
    if (node.type !== 'ImportDeclaration' || node.source.value !== SOURCE || node.importKind === 'type') continue
    importEnd = node.end
    for (const specifier of node.specifiers as Node[]) {
      if (specifier.type === 'ImportNamespaceSpecifier') namespaces.add(specifier.local.name)
      else if (specifier.type === 'ImportSpecifier' && specifier.importKind !== 'type' && getName(specifier.imported) === 'ClientOnly') names.add(specifier.local.name)
    }
  }
  if (!names.size && !namespaces.size) return

  const references = getModuleReferences(program)
  const identifiers = new Set<string>()
  const elements: Node[] = []
  walk(program, (node) => {
    if (node.type === 'Identifier' || node.type === 'JSXIdentifier') identifiers.add(node.name)
    if (node.type === 'JSXElement' && isClientOnly(node.openingElement.name, names, namespaces, references)) elements.push(node)
  })
  let children$ = 'children$'
  for (let i = 1; identifiers.has(children$); i++) children$ = `children${i}$`

  const boundaries: { element: Node; range: [number, number]; imports: Node[] }[] = []
  for (const element of elements) {
    const { openingElement, closingElement, children } = element
    const childrenAttribute = (openingElement.attributes as Node[]).find((a) => a.type === 'JSXAttribute' && a.name.name === 'children')
    if (children.some((child: Node) => !isBlank(child))) boundaries.push({ element, range: [openingElement.end, closingElement.start], imports: [] })
    else if (childrenAttribute?.value) {
      const { value } = childrenAttribute
      const expression = value.type === 'JSXExpressionContainer' ? value.expression : value
      boundaries.push({ element, range: [expression.start, expression.end], imports: [] })
    }
  }
  if (!boundaries.length) return

  const edits: Edit[] = []
  for (const [declaration, uses] of getClientOnlyImports(program, references, boundaries)) {
    edits.push({ start: declaration.start, end: declaration.end, text: '' })
    // The innermost boundary around each use imports it: an outer boundary's binding would be a capture of the inner QRL
    for (const use of uses) {
      const boundary = boundaries.filter(({ range }) => range[0] <= use.start && use.end <= range[1]).at(-1)!
      if (!boundary.imports.includes(declaration)) boundary.imports.push(declaration)
    }
  }
  for (const { element, range, imports } of boundaries) {
    const { openingElement, closingElement } = element
    const [head, tail] = imports.length
      ? [`async () => { const [${imports.map(getBindings).join(', ')}] = await Promise.all([${imports.map((d) => `import(${JSON.stringify(d.source.value)})`).join(', ')}]); return `, ' }']
      : ['() => ', '']
    if (range[0] === openingElement.end) {
      // <ClientOnly ...>children</ClientOnly> -> <ClientOnly ... _render$={children$(() => <>children</>)} />
      edits.push({ start: openingElement.end - 1, end: openingElement.end, text: ` _render$={${children$}(${head}<>` })
      edits.push({ start: closingElement.start, end: closingElement.end, text: `</>${tail})} />` })
    } else {
      // children={expression} -> _render$={children$(() => expression)}
      const childrenAttribute = (openingElement.attributes as Node[]).find((a) => a.type === 'JSXAttribute' && a.name.name === 'children')!
      edits.push({ start: childrenAttribute.start, end: range[0], text: `_render$={${children$}(${head}` })
      edits.push({ start: range[1], end: childrenAttribute.end, text: `${tail})}` })
    }
  }
  edits.push({ start: importEnd, end: importEnd, text: `${code[importEnd - 1] === ';' ? '' : ';'} import { children$${children$ === 'children$' ? '' : ` as ${children$}`} } from '${SOURCE}';` })
  return applyEdits(code, edits)
}

// The imports whose bindings only <ClientOnly>'s children use, with those uses
function getClientOnlyImports(program: Node, references: Set<Node>, boundaries: { range: [number, number] }[]): Map<Node, Node[]> {
  const imports = new Map<string, Node>()
  const sideEffectImports = new Set<string>()
  for (const node of program.body as Node[]) {
    if (node.type !== 'ImportDeclaration' || node.importKind === 'type') continue
    if (!node.specifiers.length) sideEffectImports.add(node.source.value)
    for (const specifier of node.specifiers as Node[]) if (specifier.importKind !== 'type') imports.set(specifier.local.name, node)
  }
  const usedInside = new Map<Node, Node[]>()
  const sourcesUsedOutside = new Set<string>(sideEffectImports)
  for (const node of references) {
    const declaration = imports.get(node.name)
    if (!declaration) continue
    if (boundaries.some(({ range: [start, end] }) => start <= node.start && node.end <= end)) usedInside.set(declaration, [...(usedInside.get(declaration) ?? []), node])
    else sourcesUsedOutside.add(declaration.source.value)
  }
  for (const declaration of usedInside.keys()) if (sourcesUsedOutside.has(declaration.source.value)) usedInside.delete(declaration)
  return usedInside
}

// `{ default: A, B, "C": D }` for `import A, { B, C as D }`, `N` for `import * as N`
function getBindings(declaration: Node): string {
  const properties = (declaration.specifiers as Node[]).flatMap(({ type, importKind, imported, local }) => {
    if (importKind === 'type') return []
    if (type === 'ImportNamespaceSpecifier') return [`...${local.name}`]
    const name = type === 'ImportDefaultSpecifier' ? 'default' : getName(imported)
    return [name === local.name ? name : `${JSON.stringify(name)}: ${local.name}`]
  })
  return properties.length === 1 && properties[0]!.startsWith('...') ? properties[0]!.slice(3) : `{ ${properties.join(', ')} }`
}

function isClientOnly(name: Node, names: Set<string>, namespaces: Set<string>, references: Set<Node>): boolean {
  if (name.type === 'JSXIdentifier') return names.has(name.name) && references.has(name)
  return (
    name.type === 'JSXMemberExpression' &&
    name.object.type === 'JSXIdentifier' &&
    namespaces.has(name.object.name) &&
    references.has(name.object) &&
    name.property.name === 'ClientOnly'
  )
}

type Scope = { names: Set<string>; parent: Scope | undefined }

const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'])
const BLOCKS = new Set(['BlockStatement', 'StaticBlock', 'SwitchStatement', 'ForStatement', 'ForInStatement', 'ForOfStatement'])
const TS_VALUES = new Set(['TSEnumDeclaration', 'TSEnumBody', 'TSEnumMember', 'TSModuleDeclaration', 'TSModuleBlock'])

/** The identifiers reading a binding of the module's top level, e.g. an import's, rather than one a function, block or catch clause declares */
function getModuleReferences(program: Node): Set<Node> {
  const references = new Set<Node>()
  const isLocal = (name: string, scope: Scope | undefined): boolean => !!scope && (scope.names.has(name) || isLocal(name, scope.parent))
  const visitPattern = (pattern: Node, scope: Scope | undefined) => walkPattern(pattern, () => {}, (node, parent, key) => visit(node, scope, parent, key))
  const visit = (node: Node, scope: Scope | undefined, parent: Node, key: string): void => {
    if (node.type === 'ImportDeclaration' || (node.type.startsWith('Export') && node.source)) return
    // TypeScript's nodes are erased, but for enums, namespaces and the expressions they wrap, e.g. `x as T`
    if (node.type.startsWith('TS') && !node.expression && !TS_VALUES.has(node.type)) return
    if (node.type === 'Identifier' || node.type === 'JSXIdentifier') {
      if (isReference(parent, key) && !isLocal(node.name, scope)) references.add(node)
      return
    }
    if (FUNCTIONS.has(node.type) || node.type === 'CatchClause') {
      const params: Node[] = node.type === 'CatchClause' ? (node.param ? [node.param] : []) : node.params
      const names = new Set<string>()
      if (node.type === 'FunctionExpression' && node.id) names.add(node.id.name)
      for (const param of params) walkPattern(param, (name) => names.add(name))
      if (node.type !== 'CatchClause') addVars(node.body, names)
      const inner = { names, parent: scope }
      for (const param of params) visitPattern(param, inner)
      return visit(node.body, inner, node, 'body')
    }
    if (node.type === 'VariableDeclarator') {
      visitPattern(node.id, scope)
      if (node.init) visit(node.init, scope, node, 'init')
      return
    }
    if (node.type === 'ClassExpression' && node.id) scope = { names: new Set([node.id.name]), parent: scope }
    if (BLOCKS.has(node.type)) scope = { names: getLexicalNames(node), parent: scope }
    for (const [childKey, value] of Object.entries(node)) {
      for (const child of Array.isArray(value) ? value : [value]) {
        if (child && typeof child === 'object' && typeof child.type === 'string') visit(child, scope, node, childKey)
      }
    }
  }
  for (const node of program.body as Node[]) visit(node, undefined, program, 'body')
  return references
}

// An identifier naming a declaration, a label, an export, a JSX attribute or a property reads no binding
function isReference(parent: Node, key: string): boolean {
  if (key === 'id' || key === 'label' || key === 'exported' || parent.type === 'JSXAttribute') return false
  return (key !== 'key' && key !== 'property') || parent.computed
}

// Calls `bind` with each name a binding pattern declares, and `read` with each expression it reads: default values and computed keys
function walkPattern(node: Node, bind: (name: string) => void, read: (node: Node, parent: Node, key: string) => void = () => {}): void {
  if (node.type === 'Identifier') bind(node.name)
  else if (node.type === 'AssignmentPattern') {
    walkPattern(node.left, bind, read)
    read(node.right, node, 'right')
  } else if (node.type === 'RestElement') walkPattern(node.argument, bind, read)
  else if (node.type === 'TSParameterProperty') walkPattern(node.parameter, bind, read)
  else if (node.type === 'ArrayPattern') for (const element of node.elements) element && walkPattern(element, bind, read)
  else if (node.type === 'ObjectPattern') {
    for (const property of node.properties as Node[]) {
      if (property.type === 'RestElement') walkPattern(property.argument, bind, read)
      else {
        if (property.computed) read(property.key, property, 'key')
        walkPattern(property.value, bind, read)
      }
    }
  }
}

// The names a block declares with let, const, class or function
function getLexicalNames(block: Node): Set<string> {
  const statements: (Node | null)[] =
    block.type === 'SwitchStatement' ? block.cases.flatMap((c: Node) => c.consequent) : block.type === 'ForStatement' ? [block.init] : block.left ? [block.left] : block.body
  const names = new Set<string>()
  for (const statement of statements) {
    if (statement?.type === 'VariableDeclaration' && statement.kind !== 'var') for (const declarator of statement.declarations) walkPattern(declarator.id, (name) => names.add(name))
    else if ((statement?.type === 'FunctionDeclaration' || statement?.type === 'ClassDeclaration') && statement.id) names.add(statement.id.name)
  }
  return names
}

// Adds the names a function's `var` declarations hoist to its scope
function addVars(body: Node, names: Set<string>): void {
  walk(body, (node) => {
    if (FUNCTIONS.has(node.type)) return false
    if (node.type === 'VariableDeclaration' && node.kind === 'var') for (const declarator of node.declarations) walkPattern(declarator.id, (name) => names.add(name))
  })
}

// JSX drops whitespace with a line break
function isBlank(child: Node): boolean {
  return (child.type === 'JSXText' && /^\s*$/.test(child.value) && child.value.includes('\n')) || (child.type === 'JSXExpressionContainer' && child.expression.type === 'JSXEmptyExpression')
}

function getName(node: Node): string {
  return node.type === 'Identifier' ? node.name : node.value
}

// Calls `visit` on each node, depth first; `false` skips the node's children
function walk(node: Node, visit: (node: Node) => boolean | void): void {
  if (visit(node) === false) return
  for (const value of Object.values(node)) {
    for (const child of Array.isArray(value) ? value : [value]) {
      if (child && typeof child === 'object' && typeof child.type === 'string') walk(child, visit)
    }
  }
}

function applyEdits(code: string, edits: Edit[]): string {
  let result = ''
  let position = 0
  for (const edit of [...edits].sort((a, b) => a.start - b.start)) {
    result += code.slice(position, edit.start) + edit.text
    position = edit.end
  }
  return result + code.slice(position)
}
