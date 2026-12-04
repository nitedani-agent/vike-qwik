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

// A check before its first value fails the call, as in a function that returns
export const countdown = server$(async function* (from: number) {
  if (from > 10) throw new Error('Counting down from more than 10 takes too long')
  this.cookies.set('countdown', String(from), { path: '/' })
  for (let i = from; i >= 0; i--) yield i
})

// A failure after its first value: the browser gets that value, then the error
export const countThenFail = server$(async function* () {
  yield 1
  throw new Error('Counting failed after 1')
})

export const getUserName = server$(function () {
  return (this.locals.user as { name: string } | null)?.name ?? null
})

export const getVisits = server$(function () {
  return Number(this.cookies.get('visits') ?? 0)
})

// A form posted to the page, which works without JavaScript: the page reads it as it renders
export const getPostedName = server$(async function () {
  return this.request.method === 'POST' ? String((await this.request.formData()).get('name')) : null
})
