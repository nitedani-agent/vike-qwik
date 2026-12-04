export { assertRenderMode }

function assertRenderMode(pageId: string | null, ssr: unknown, clientHooks: unknown): void {
  if (ssr === false && clientHooks === false) {
    throw new Error(
      `[vike-qwik] The page ${pageId} has ssr: false, so the browser renders it, and clientHooks: false, so the browser loads no code for it: remove one of them`,
    )
  }
}
