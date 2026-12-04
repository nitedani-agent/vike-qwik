// Vike's public config names a value's file only as a display string, so this reads its internal page configs
export { getPageConfigs, getPageParts, getConfigValue, getConfigValues }
export type { PageConfig, PagePart }

import path from 'node:path'
import { getVikeConfig } from 'vike/plugin'

type PageConfigs = ReturnType<typeof getVikeConfig>['dangerouslyUseInternals']['_pageConfigs']
type PageConfig = PageConfigs[number]
type ConfigValueSource = PageConfig['configValueSources'][string][number]
/** An import of a page's Page, Layout or Wrapper: `id` as the importer's resolver resolves it */
type PagePart = { configName: (typeof PART_NAMES)[number]; importPath: string; importer: string | undefined; exportName: string }

const PART_NAMES = ['Page', 'Layout', 'Wrapper'] as const

function getPageConfigs(): PageConfigs {
  return getVikeConfig().dangerouslyUseInternals._pageConfigs
}

/** The page's Page, Layouts and Wrappers, each list as Vike orders it: innermost first */
function getPageParts({ configValueSources }: PageConfig): PagePart[] {
  return PART_NAMES.flatMap((configName) =>
    (configValueSources[configName] ?? []).flatMap((source) => getImports(source).map((part) => ({ ...part, configName }))),
  )
}

/** A config's value set in a +config file, e.g. ssr */
function getConfigValue(pageConfig: PageConfig, configName: string): unknown {
  return getConfigValues(pageConfig, configName)[0]
}

/** Each value of a cumulative config with `env.config`, e.g. passToClient */
function getConfigValues(pageConfig: PageConfig, configName: string): unknown[] {
  return (pageConfig.configValueSources[configName] ?? []).flatMap((source) => (source.valueIsLoaded ? [source.value] : []))
}

// The +Page file, or each import string in a +config value: an extension's, or the one Vike makes of a +config file's import
function getImports(source: ConfigValueSource): Omit<PagePart, 'configName'>[] {
  const { definedAt } = source
  if (!('filePathAbsoluteFilesystem' in definedAt)) return []
  if (source.valueLoadedViaImport) {
    const { filePathAbsoluteFilesystem: file, importPathAbsolute, fileExportName } = definedAt
    const importer = source.plusFile?.filePath.filePathAbsoluteFilesystem ?? undefined
    return [importPathAbsolute ? { importPath: importPathAbsolute, importer, exportName: fileExportName ?? 'default' } : { importPath: file!, importer: undefined, exportName: fileExportName ?? 'default' }]
  }
  if (!source.valueIsLoaded) return []
  const importer = definedAt.filePathAbsoluteFilesystem ?? undefined
  return getPointerImports(source.value).map(({ importPath, exportName }) =>
    path.isAbsolute(importPath) ? { importPath, importer: undefined, exportName } : { importPath, importer, exportName },
  )
}

function getPointerImports(value: unknown): { importPath: string; exportName: string }[] {
  if (typeof value === 'string') {
    const parts = value.replace(/^​/, '').split(':')
    if (parts[0] !== 'import' || parts.length < 2) return []
    return parts.length === 2 ? [{ importPath: parts[1]!, exportName: 'default' }] : [{ importPath: parts.slice(1, -1).join(':'), exportName: parts.at(-1)! }]
  }
  return value && typeof value === 'object' ? Object.values(value).flatMap(getPointerImports) : []
}
