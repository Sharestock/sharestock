'use client'

import { useSyncExternalStore } from 'react'

/**
 * Reads a browser-only value (the URL, the user agent) as an external store.
 *
 * These values do not exist while rendering on the server, and reading them in an
 * effect would mean rendering once with a wrong answer and then correcting it.
 * `null` means "not known yet", which callers must render as a loading state
 * rather than as an absent value: on the claim page the difference between "no
 * key yet" and "no key" is the difference between a spinner and telling someone
 * their gift link is broken.
 */
export function useClientValue<T extends string | number | boolean>(read: () => T): T | null {
  return useSyncExternalStore(subscribeToNothing, read, () => null)
}

/** Same, but re-reads whenever the fragment changes. */
export function useClientValueOnHashChange<T extends string | number | boolean>(
  read: () => T,
): T | null {
  return useSyncExternalStore(subscribeToHashChange, read, () => null)
}

function subscribeToNothing(): () => void {
  return () => {}
}

function subscribeToHashChange(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}
