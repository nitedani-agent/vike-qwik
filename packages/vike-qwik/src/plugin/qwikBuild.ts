// Adapts Qwik's Vite plugin, which builds a whole Qwik app, to Vike's builds; checks the @qwik.dev/core 2.0.0-rc.5 hooks it changes
export { qwikBuild, readClientManifest }

import fs from 'node:fs'
import path from 'node:path'
import { qwikVite, type QwikManifest, type QwikVitePluginOptions } from '@qwik.dev/core/optimizer'
import { getVikeConfig } from 'vike/plugin'
import { defaultClientConditions, type Environment, type EnvironmentModuleNode, type HotUpdateOptions, type Plugin, type ResolvedConfig, type UserConfig } from 'vite'
import type { QwikOptions } from '../types/Config.js'

const MANIFEST_ID = 'virtual:vike-qwik:manifest'

async function qwikBuild(): Promise<Plugin[]> {
  const options: QwikVitePluginOptions = {
    srcDir: '.',
    // Vike gives the entries: none here, else Qwik requires src/root
    client: { input: [], outDir: 'dist/client' },
    lint: false,
  }
  const plugins = (await Promise.all(qwikVite(options) as unknown as (Plugin | Promise<Plugin>)[])) as Plugin[]
  const qwikPlugin = getPlugin(plugins, 'vite-plugin-qwik')
  const qwikPostPlugin = getPlugin(plugins, 'vite-plugin-qwik-post')

  wrapHook(qwikPlugin, 'config', async (original, userConfig: UserConfig, env) => {
    // Vike resolved its config before it added the plugins of +vite
    options.experimental = (getVikeConfig().config as { qwik?: QwikOptions }).qwik?.experimental as QwikVitePluginOptions['experimental']
    const config = (await original(userConfig, env)) as UserConfig | undefined
    if (!config?.build) return config
    const { outDir: _outDir, rolldownOptions = {}, ...build } = config.build
    const { input: _input, output, ...rolldownOptionsRest } = rolldownOptions
    // Vike warns without it, and adds each page's CSS itself
    build.cssCodeSplit = true
    let client: UserConfig['environments'] = undefined
    if (output && !Array.isArray(output)) {
      // Vike asserts its own asset names
      const { assetFileNames: _assetFileNames, ...clientOutput } = output as Record<string, any>
      // Rolldown warns about a group without a name; TODO: remove once https://github.com/QwikDev/qwik/issues/9686 is released
      const groups = clientOutput.codeSplitting?.groups
      if (Array.isArray(groups)) {
        clientOutput.codeSplitting = {
          ...clientOutput.codeSplitting,
          groups: groups.map((group: any, i: number) => (group && !group.debugName ? { ...group, debugName: `qwik-${i}` } : group)),
        }
      }
      // Qwik's chunk names (build/q-*.js) and grouping are for the browser; the server keeps Vike's entry names
      client = { client: { build: { rolldownOptions: { output: clientOutput } } } }
    }
    return { ...config, build: { ...build, rolldownOptions: rolldownOptionsRest }, environments: { ...config.environments, ...client } }
  })
  wrapHook(qwikPlugin, 'configEnvironment', async (original, name: string, config: any, env) => {
    const result = (await original(name, config, env)) as any
    // Qwik sets client conditions to ['min'] in production, skipping Vite's defaults; TODO: remove once https://github.com/QwikDev/qwik/issues/9690 is released
    if (name === 'client' && result?.resolve?.conditions) {
      const conditions = config.resolve?.conditions ?? defaultClientConditions
      return { ...result, resolve: { ...result.resolve, conditions: [...new Set([...result.resolve.conditions, ...conditions])] } }
    }
    return result
  })
  // Qwik splices Vite's import-analysis plugin out of config.plugins, dropping dynamic-import CSS; TODO: remove once https://github.com/QwikDev/qwik/issues/9691 is released
  wrapHook(qwikPlugin, 'configResolved', (original, config: ResolvedConfig) =>
    original({ ...config, plugins: [...config.plugins] } as ResolvedConfig),
  )
  // Qwik emits the browser's loader and preloader: not into the server build
  wrapHook(qwikPlugin, 'buildStart', function (this: any, original, ...args: unknown[]) {
    if (this.environment?.config.consumer === 'server' && this.environment.mode !== 'dev') return
    return original(...args)
  })
  // Qwik's HMR bridge updates a JSX file's components, which Vite and Vike would otherwise answer with a page reload
  wrapHook(qwikPostPlugin, 'hotUpdate', async function (this: any, original, ctx: HotUpdateOptions) {
    await original(ctx)
    const invalidated = new Set<EnvironmentModuleNode>()
    const jsx = ctx.modules.filter((mod) => mod.file && /\.[mc]?[jt]sx$/.test(mod.file))
    if (!jsx.length) return
    for (const mod of jsx) this.environment.moduleGraph.invalidateModule(mod, invalidated, ctx.timestamp, true)
    // Qwik announces the server's modules only, which lack a page the browser reached by client navigation
    if (this.environment.name === 'client' && !ctx.server.environments.ssr?.moduleGraph.getModulesByFile(ctx.file)?.size) {
      this.environment.hot.send({ type: 'custom', event: 'qwik:hmr', data: { files: jsx.map((mod) => mod.url.split('?')[0]), t: ctx.timestamp } })
    }
    return ctx.modules.filter((mod) => !jsx.includes(mod))
  })
  // Vike owns the HTML and the preview server
  delete qwikPostPlugin.transformIndexHtml
  delete qwikPostPlugin.configurePreviewServer
  // Qwik writes a server entry of its own
  wrapHook(qwikPostPlugin, 'writeBundle', function (this: any, original, ...args: unknown[]) {
    if (this.environment?.config.consumer === 'server') return
    return original(...args)
  })

  return [...plugins, manifestPlugin()]
}

/** The client build's Qwik manifest, inlined into the server build: the server maps each QRL to its chunk without reading a file */
function manifestPlugin(): Plugin {
  const RESOLVED_ID = `\0${MANIFEST_ID}`
  return {
    name: 'vike-qwik:manifest',
    resolveId: (id) => (id === MANIFEST_ID ? RESOLVED_ID : undefined),
    load(id) {
      if (id !== RESOLVED_ID) return
      // Qwik maps the QRLs to the dev server's URLs
      if (this.environment.mode === 'dev' || this.environment.config.consumer === 'client') return 'export const manifest = undefined;'
      const { manifestHash, preloader, qwikLoader, bundleGraphAsset, injections, mapping, bundleGraph } = readClientManifest(this.environment)
      return `export const manifest = ${JSON.stringify({ manifestHash, preloader, qwikLoader, bundleGraphAsset, injections, mapping, bundleGraph })};`
    },
  }
}

/** The Qwik manifest of the client build, which Vike builds before the server */
function readClientManifest(environment: Environment): QwikManifest {
  const config = environment.getTopLevelConfig()
  const manifestPath = path.join(path.resolve(config.root, config.environments.client!.build.outDir), 'q-manifest.json')
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`[vike-qwik] The client build's Qwik manifest ${manifestPath} is missing: build the client before the server`)
  }
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8'))
}

function getPlugin(plugins: Plugin[], name: string): Plugin {
  const plugin = plugins.find((p) => p?.name === name)
  if (!plugin) throw new Error(`[vike-qwik] @qwik.dev/core's Vite plugin ${name} is missing: install the @qwik.dev/core version vike-qwik supports`)
  return plugin
}

type Hook = (this: any, ...args: any[]) => unknown
// Calls `wrapper` instead of the plugin's hook, given the hook bound to the same `this`; keeps the hook's order and filter
function wrapHook(plugin: Plugin, name: keyof Plugin, wrapper: (this: any, original: (...args: any[]) => unknown, ...args: any[]) => unknown): void {
  const hook = plugin[name] as Hook | { handler: Hook } | undefined
  if (!hook) throw new Error(`[vike-qwik] @qwik.dev/core's Vite plugin ${plugin.name} has no ${name} hook: install the @qwik.dev/core version vike-qwik supports`)
  const handler = typeof hook === 'function' ? hook : hook.handler
  const wrapped = function (this: any, ...args: any[]) {
    return wrapper.call(this, (...originalArgs: any[]) => handler.apply(this, originalArgs), ...args)
  }
  ;(plugin as any)[name] = typeof hook === 'function' ? wrapped : { ...hook, handler: wrapped }
}
