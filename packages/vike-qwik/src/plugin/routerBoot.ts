// A resumable page runs nothing before an interaction: Vike's client entry loads on the first link click or history navigation
// TODO: remove once Vike can load its client entry lazily (no Vike issue yet)
export { routerBoot }

import fs from 'node:fs'
import type { Plugin } from 'vite'

const ENTRIES = {
  client: '/vike/dist/client/runtime-client-routing/entry.js',
  server: '/vike/dist/client/runtime-server-routing/entry.js',
  // vike/client/router: navigate() and prefetch() start the router first
  api: '/vike/dist/client/runtime-client-routing/index.js',
}
const REAL = 'vike-qwik-real-entry'

function routerBoot(): Plugin {
  return {
    name: 'vike-qwik:router-boot',
    enforce: 'pre',
    applyToEnvironment: (environment) => environment.config.consumer === 'client',
    // Pre-bundled, Vike's entry couldn't be replaced
    config: () => ({ optimizeDeps: { exclude: ['vike'] } }),
    async resolveId(id, importer) {
      if (!isReal(id)) return
      const resolved = await this.resolve(id.split('?')[0]!, importer, { skipSelf: true })
      return resolved && `${resolved.id.split('?')[0]}?${REAL}`
    },
    load(id) {
      // In dev, Vite adds ?v=<hash>
      const file = id.split('?')[0]!
      if (isReal(id)) return fs.readFileSync(file, 'utf-8')
      if (file.endsWith(ENTRIES.client)) return getStub(`${file}?${REAL}`, true)
      if (file.endsWith(ENTRIES.server)) return getStub(`${file}?${REAL}`, false)
      if (file.endsWith(ENTRIES.api)) return `await globalThis.__vikeQwikBoot?.();\n${fs.readFileSync(file, 'utf-8')}`
    },
  }
}

function isReal(id: string): boolean {
  return new URLSearchParams(id.split('?')[1]).has(REAL)
}

// With Server Routing, a resumable page has nothing for Vike to do: links load documents
function getStub(realEntry: string, isClientRouting: boolean): string {
  return `const boot = () => import(${JSON.stringify(realEntry)});
const root = document.querySelector('[data-vike-qwik-root]');
// Without SSR, Vike's onRenderClient() mounts the page
if (!root || !root.hasAttribute('q:container')) boot();
${
  !isClientRouting
    ? ''
    : `else {
  const onClick = (ev) => {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    const link = ev.target instanceof Element ? ev.target.closest('a[href]') : null;
    if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download') || link.hasAttribute('rel') && /\\bexternal\\b/.test(link.rel)) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search && url.hash)) return;
    ev.preventDefault();
    start();
    // Vike's own link handler takes the click again
    boot().then(() => link.click(), () => location.assign(url.href));
  };
  const onPopState = () => {
    start();
    boot();
  };
  const start = () => {
    document.removeEventListener('click', onClick);
    window.removeEventListener('popstate', onPopState);
  };
  document.addEventListener('click', onClick);
  window.addEventListener('popstate', onPopState);
  window.__vikeQwikBoot = () => (start(), boot());
}`
}`
}
