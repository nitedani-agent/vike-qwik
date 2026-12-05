// virtual:vike-qwik:views loads a page's components in the browser; as a client build entry, it builds every page's handlers
export { views, toModuleUrl }

import path from 'node:path'
import type { Plugin, ResolvedConfig } from 'vite'
import { assertRenderMode } from '../integration/assertRenderMode.js'
import { getPassToClient } from '../integration/pageContextView.js'
import { getConfigValue, getConfigValues, getPageConfigs, getPageParts } from './pageParts.js'

const VIEWS_ID = 'virtual:vike-qwik:views'
const RESOLVED_ID = `\0${VIEWS_ID}`

function views(): Plugin {
  return {
    name: 'vike-qwik:views',
    resolveId: (id) => (id === VIEWS_ID ? RESOLVED_ID : undefined),
    buildStart() {
      if (this.environment.mode === 'build' && this.environment.config.consumer === 'client') {
        this.emitFile({ type: 'chunk', id: VIEWS_ID, name: 'vike-qwik-views' })
      }
    },
    async load(id) {
      if (id !== RESOLVED_ID) return
      const isDev = this.environment.mode === 'dev'
      const imports: string[] = []
      const importIndex = new Map<string, number>()
      const entries: string[] = []
      for (const pageConfig of getPageConfigs()) {
        assertRenderMode(pageConfig.pageId, getConfigValue(pageConfig, 'ssr'), getConfigValue(pageConfig, 'clientHooks'))
        const parts: Record<string, string[]> = { Page: [], Layout: [], Wrapper: [] }
        for (const { configName, importPath, importer, exportName } of getPageParts(pageConfig)) {
          const resolved = await this.resolve(importPath, importer)
          if (!resolved) throw new Error(`[vike-qwik] Can't resolve ${importPath}${importer ? ` imported by ${importer}` : ''}`)
          let i = importIndex.get(resolved.id)
          if (i === undefined) {
            i = imports.push(isDev ? JSON.stringify(toDevUrl(resolved.id, this.environment.getTopLevelConfig())) : `() => import(${JSON.stringify(resolved.id)})`) - 1
            importIndex.set(resolved.id, i)
          }
          parts[configName]!.push(`[${i}, ${JSON.stringify(exportName)}]`)
        }
        const passToClient = getPassToClient(getConfigValues(pageConfig, 'passToClient') as unknown[][])
        entries.push(
          `  ${JSON.stringify(pageConfig.pageId)}: { Page: [${parts.Page![0] ?? ''}], Layouts: [${parts.Layout!.join(', ')}], Wrappers: [${parts.Wrapper!.join(', ')}], passToClient: ${JSON.stringify(passToClient)} },`,
        )
      }
      // Dev imports the pages by URL, unknown to Vite's module graph: Vike's dev server would add each loaded page's CSS to every page
      return `const imports = [${imports.join(', ')}]${isDev ? '.map((url) => () => import(/* @vite-ignore */ url))' : ''};
const views = {
${entries.join('\n')}
};
const load = ([i, exportName]) => imports[i]().then((module) => module[exportName]);
export async function loadView(pageId) {
  const view = views[pageId];
  if (!view) throw new Error('[vike-qwik] Unknown page ' + pageId);
  const [[Page], Layouts, Wrappers] = await Promise.all([view.Page, view.Layouts, view.Wrappers].map((parts) => Promise.all(parts.map(load))));
  return { Page, Layouts, Wrappers, passToClient: view.passToClient };
}
`
    },
  }
}

function toDevUrl(id: string, { root, base }: ResolvedConfig): string {
  const url = toModuleUrl(id, root)
  return base.replace(/\/$/, '') + (url.startsWith('/') ? url : `/@id/${url.replace('\0', '__x00__')}`)
}

// The module's URL in Vite's dev module graph: its browser URL without base and /@id/
function toModuleUrl(id: string, root: string): string {
  return id.startsWith(`${root}/`) ? id.slice(root.length) : path.isAbsolute(id) ? path.posix.join('/@fs/', id) : id
}
