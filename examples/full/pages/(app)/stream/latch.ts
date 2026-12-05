// The e2e test holds the resource of /stream?held until it requests /stream?release, see +middleware
const holds = new Set<() => void>()

export function hold(): Promise<void> {
  return new Promise((resolve) => holds.add(resolve))
}

export function releaseHolds() {
  for (const resolve of holds) resolve()
  holds.clear()
}
