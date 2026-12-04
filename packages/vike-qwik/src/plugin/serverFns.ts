// virtual:vike-qwik:server-fns maps each server$() hash to its module, for a server that never rendered its page
export { serverFns }

import type { DevEnvironment, Plugin, Rollup } from 'vite'
import { getPageConfigs, getPageParts } from './pageParts.js'

const SERVER_FNS_ID = 'virtual:vike-qwik:server-fns'
const RESOLVED_ID = `\0${SERVER_FNS_ID}`
// Qwik's optimizer makes server$(fn) serverQrl(q_<name>_<hash>), and Vite's dev SSR transform (0, ...serverQrl)(q_...)
const SERVER_QRL_CALL = /\bserverQrl\)?\(\s*q_([\w$]+)/g

function serverFns(): Plugin {
  return {
    name: 'vike-qwik:server-fns',
    applyToEnvironment: (environment) => environment.config.consumer === 'server',
    resolveId: (id) => (id === SERVER_FNS_ID ? RESOLVED_ID : undefined),
    async load(id) {
      if (id !== RESOLVED_ID) return
      const table = new Map<string, string>()
      const queue: { id: string; importer: string | undefined }[] = getPageConfigs().flatMap((pageConfig) =>
        getPageParts(pageConfig).map(({ importPath, importer }) => ({ id: importPath, importer })),
      )
      const seen = new Set<string>()
      for (let next = queue.shift(); next; next = queue.shift()) {
        const resolved = await this.resolve(next.id, next.importer)
        // Qwik itself declares no server$() function
        if (!resolved || resolved.external || seen.has(resolved.id) || resolved.id.includes('/node_modules/@qwik.dev/')) continue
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

// The module's code after the plugins transformed it, and what it imports
async function loadModule(context: Rollup.PluginContext & { environment: any }, id: string): Promise<{ code: string; imports: string[] }> {
  if (context.environment.mode === 'dev') {
    // Vite's dev server gives this.load()'s modules no code
    const environment = context.environment as DevEnvironment
    const result = await environment.transformRequest(id)
    const module = environment.moduleGraph.getModuleById(id)
    return { code: result?.code ?? '', imports: [...(module?.importedModules ?? [])].flatMap((m) => (m.id ? [m.id] : [])) }
  }
  const module = await context.load({ id, resolveDependencies: true })
  return { code: module.code ?? '', imports: [...module.importedIds, ...module.dynamicallyImportedIds] }
}
