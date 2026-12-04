// The app's session: what it sets, every server hook and server$() function reads
export default function sessionMiddleware(request: Request) {
  const sessionToken = /(?:^|;\s*)session=([^;]*)/.exec(request.headers.get('cookie') ?? '')?.[1]
  return { user: sessionToken ? { name: 'Alice', sessionToken } : null }
}

declare global {
  namespace Vike {
    interface PageContext {
      user?: { name: string; sessionToken?: string } | null
    }
  }
}
