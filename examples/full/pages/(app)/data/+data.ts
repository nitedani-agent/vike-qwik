import type { PageContextServer } from 'vike/types'

export type Data = Awaited<ReturnType<typeof data>>

export async function data(pageContext: PageContextServer) {
  pageContext._moviesSource = 'the example data'
  return {
    movies: ['A New Hope', 'The Empire Strikes Back', 'Return of the Jedi'],
    // The session token itself stays on the server; pre-rendering reads no cookies
    isLoggedIn: !!pageContext.cookies.get('session'),
  }
}

declare global {
  namespace Vike {
    interface PageContext {
      _moviesSource?: string
    }
  }
}
