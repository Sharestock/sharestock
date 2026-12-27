'use client'

import { useSyncExternalStore } from 'react'

/**
 * The current time, in unix seconds, as a subscribable store.
 *
 * Unlock and expiry are wall-clock facts that change while someone is looking at
 * the page: a gift that is locked when it loads may be claimable a minute later,
 * and the UI has to notice without a refresh. Reading `Date.now()` during render
 * would be impure and would freeze at whatever the first render saw.
 *
 * Returns `null` until the clock has started, which callers must render as
 * "checking" rather than as a time. Guessing here would mean briefly telling
 * someone their gift is locked, or expired, when it is not.
 */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null)
}

const TICK_MS = 5_000

let seconds: number | null = null
let timer: ReturnType<typeof setInterval> | null = null
const listeners = new Set<() => void>()

function getSnapshot(): number | null {
  return seconds
}

function tick(): void {
  const next = Math.floor(Date.now() / 1000)
  if (next === seconds) return
  seconds = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (timer === null) {
    tick()
    timer = setInterval(tick, TICK_MS)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }
}
