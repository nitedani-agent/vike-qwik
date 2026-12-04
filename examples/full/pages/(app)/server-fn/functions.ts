import { server$ } from 'vike-qwik/server'

// The browser gets a stub calling the server: neither this value nor the code reading it reaches its bundles
const SERVER_ONLY_SECRET = 'server-only-secret-3f9a'

export const greet = server$(function (name: string) {
  const visits = Number(this.cookies.get('visits') ?? 0) + 1
  this.cookies.set('visits', String(visits), { path: '/', httpOnly: true, sameSite: 'lax' })
  const user = this.locals.user as { name: string } | null
  return {
    message: `Hello ${name}, from the server`,
    visits,
    user: user?.name ?? null,
    secretLength: SERVER_ONLY_SECRET.length,
  }
})

export const countTo = server$(async function* (to: number) {
  for (let i = 1; i <= to; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100))
    yield i
  }
})
