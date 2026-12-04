import { expect, test } from 'vitest'
import type { PageContext } from 'vike/types'
import { getHeadSetting } from './getHeadSetting.js'
import type { PageContextInternal } from '../types/PageContextInternal.js'

type Ctx = PageContext & PageContextInternal

test("useConfig() wins over +config, and a +config function gets the pageContext", () => {
  const ctx = { config: { title: (c: { urlPathname: string }) => `Page ${c.urlPathname}` }, urlPathname: '/a' } as unknown as Ctx
  expect(getHeadSetting('title', ctx)).toBe('Page /a')
  ctx._configViaHook = { title: 'From useConfig()' }
  expect(getHeadSetting('title', ctx)).toBe('From useConfig()')
})

test("a cumulative setting lists the extension's value first, the page's then useConfig()'s", () => {
  const ctx = {
    config: { bodyAttributes: [{ from: 'page' }, () => ({ from: 'layout' }), { from: 'extension' }] },
    _configViaHook: { bodyAttributes: [{ from: 'useConfig()' }] },
  } as unknown as Ctx
  expect(getHeadSetting('bodyAttributes', ctx)).toEqual([{ from: 'extension' }, { from: 'layout' }, { from: 'page' }, { from: 'useConfig()' }])
})
