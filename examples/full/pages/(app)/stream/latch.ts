import { server$ } from 'vike-qwik/server'

// The e2e test holds the resource of /stream?held until it requests /stream?release, see +middleware
const holds = new Set<() => void>()

// Called while the page renders, or from the browser after a client-side navigation: a client that disconnects lets go of its hold
export const hold = server$(function () {
  const signal = this.pageContext?.abortSignal ?? this.request.signal
  return new Promise<void>((resolve) => {
    if (signal.aborted) return resolve()
    const release = () => {
      holds.delete(release)
      signal.removeEventListener('abort', release)
      resolve()
    }
    holds.add(release)
    signal.addEventListener('abort', release)
  })
})

/** Returns how many holds it released */
export function releaseHolds(): number {
  const released = holds.size
  for (const release of holds) release()
  return released
}
