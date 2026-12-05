// virtual:vike-qwik:server-fns maps each server$() hash to its module, for a server that never rendered its page
export { serverFns }

import path from 'node:path'
import type { DevEnvironment, Environment, Plugin, Rollup } from 'vite'
import { getPageConfigs, getPageParts } from './pageParts.js'
import { readClientManifest } from './qwikBuild.js'
import { toModuleUrl } from './views.js'

const SERVER_FNS_ID = 'virtual:vike-qwik:server-fns'
const RESOLVED_ID = `\0${SERVER_FNS_ID}`
// Qwik's optimizer makes server$(fn) serverQrl(q_<name>_<hash>), and Vite's dev SSR transform (0, ...serverQrl)(q_...)
const SERVER_QRL_CALL = /\bserverQrl\)?\(\s*q_([\w$]+)/g

type Import = { id: string; importer: string | undefined }

function serverFns(): Plugin {
  let client: DevEnvironment | undefined
  return {
    name: 'vike-qwik:server-fns',
    applyToEnvironment: (environment) => environment.config.consumer === 'server',
    configureServer(server) {
      client = server.environments.client
    },
    resolveId: (id) => (id === SERVER_FNS_ID ? RESOLVED_ID : undefined),
    async load(id) {
      if (id !== RESOLVED_ID) return
      const table = new Map<string, string>()
      const pageParts: Import[] = getPageConfigs().flatMap((pageConfig) =>
        getPageParts(pageConfig).map(({ importPath, importer }) => ({ id: importPath, importer })),
      )
      // The server's transform of a page drops its event handlers, and with them what they import, e.g. await import('./functions')
      const queue = [...pageParts, ...(this.environment.mode === 'dev' ? await getClientDeclarations(client!, pageParts) : getBuiltDeclarations(this.environment))]
      const seen = new Set<string>()
      for (let next = queue.shift(); next; next = queue.shift()) {
        const resolved = await this.resolve(next.id, next.importer)
        if (!resolved || resolved.external || seen.has(resolved.id) || isQwik(resolved.id)) continue
        seen.add(resolved.id)
        const { code, imports } = await loadModule(this, resolved.id)
        for (const [, name] of code.matchAll(SERVER_QRL_CALL)) {
          const hash = name!.slice(name!.lastIndexOf('_') + 1)
          const declaredBy = table.get(hash)
          if (declaredBy && declaredBy !== resolved.id) throw new Error(`[vike-qwik] The server$() functions of ${declaredBy} and ${resolved.id} have the same hash ${hash}`)
          table.set(hash, resolved.id)
        }
        for (const imported of imports) queue.push({ id: imported, importer: resolved.id })
      }
      return `export const serverFunctions = {\n${[...table].map(([hash, moduleId]) => `  ${JSON.stringify(hash)}: () => import(${JSON.stringify(moduleId)}),`).join('\n')}\n};\n`
    },
    // A changed module can declare other functions
    hotUpdate() {
      const module = this.environment.moduleGraph.getModuleById(RESOLVED_ID)
      if (module) this.environment.moduleGraph.invalidateModule(module)
    },
  }
}

// Qwik itself declares no server$() function
function isQwik(id: string): boolean {
  return id.includes('/node_modules/@qwik.dev/')
}

// The modules of the client build declaring server$() functions
function getBuiltDeclarations(environment: Environment): Import[] {
  const { root } = environment.getTopLevelConfig()
  return Object.values(readClientManifest(environment).symbols).flatMap((symbol) =>
    symbol.ctxName === 'server$' ? [{ id: path.resolve(root, symbol.origin), importer: undefined }] : [],
  )
}

// The modules of the browser's code calling serverQrl(), static and dynamic imports alike; the server's transform of each confirms it
async function getClientDeclarations(client: DevEnvironment, pageParts: Import[]): Promise<Import[]> {
  const declarations: Import[] = []
  const seen = new Set<string>()
  const resolved = await Promise.all(pageParts.map(({ id, importer }) => client.pluginContainer.resolveId(id, importer)))
  const queue = resolved.flatMap((r) => (r ? [r.id] : []))
  for (let id = queue.shift(); id; id = queue.shift()) {
    if (seen.has(id) || isQwik(id)) continue
    seen.add(id)
    const result = await client.transformRequest(toModuleUrl(id, client.config.root))
    if (result?.code.match(SERVER_QRL_CALL)) declarations.push({ id, importer: undefined })
    for (const imported of client.moduleGraph.getModuleById(id)?.importedModules ?? []) if (imported.id) queue.push(imported.id)
  }
  return declarations
}

// The module's code after the plugins transformed it, and what it imports
async function loadModule(context: Rollup.PluginContext & { environment: any }, id: string): Promise<{ code: string; imports: string[] }> {
  if (context.environment.mode === 'dev') {
    // Vite's dev server gives this.load()'s modules no code
    const environment = context.environment as DevEnvironment
    const result = await environment.transformRequest(toModuleUrl(id, environment.config.root))
    const module = environment.moduleGraph.getModuleById(id)
    return { code: result?.code ?? '', imports: [...(module?.importedModules ?? [])].flatMap((m) => (m.id ? [m.id] : [])) }
  }
  const module = await context.load({ id, resolveDependencies: true })
  return { code: module.code ?? '', imports: [...module.importedIds, ...module.dynamicallyImportedIds] }
}
