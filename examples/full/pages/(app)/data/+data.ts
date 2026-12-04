import type { PageContextServer } from 'vike/types'

export type Data = Awaited<ReturnType<typeof data>>

export async function data(pageContext: PageContextServer) {
  return {
    movies: ['A New Hope', 'The Empire Strikes Back', 'Return of the Jedi'],
    // The session token itself stays on the server
    isLoggedIn: !!pageContext.user?.sessionToken,
  }
}
