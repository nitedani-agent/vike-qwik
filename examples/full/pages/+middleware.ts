import { releaseHolds } from './(app)/stream/latch'

export default [sessionMiddleware, streamReleaseMiddleware]

// The app's session: what it sets, every server hook and server$() function reads
function sessionMiddleware(request: Request) {
  const sessionToken = /(?:^|;\s*)session=([^;]*)/.exec(request.headers.get('cookie') ?? '')?.[1]
  return { user: sessionToken ? { name: 'Alice', sessionToken } : null }
}

// See stream/latch
function streamReleaseMiddleware(request: Request) {
  const url = new URL(request.url)
  if (url.pathname !== '/stream' || !url.searchParams.has('release')) return
  releaseHolds()
  return new Response(null, { status: 204 })
}

declare global {
  namespace Vike {
    interface PageContext {
      user?: { name: string; sessionToken?: string } | null
    }
  }
}
