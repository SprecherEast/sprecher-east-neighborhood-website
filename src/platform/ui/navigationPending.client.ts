'use client'

import { useSyncExternalStore } from 'react'

/*
 * Which page moves are still on their way (#1966): each adds a token here and takes it away when it
 * ends, and the progress bar reads one yes or no from it. Moves started from code (#1967) will add
 * to the same store. A token, not a count, so that a move cleared when the browser restores the page
 * from its back and forward cache can end later without pushing the count below zero.
 *
 * Two kinds of move:
 * - one its starter ends, while it is still on screen (a link reporting Next.js's own status);
 * - one that ends when the address changes, for a link that leaves the screen as it is tapped (a
 *   link in the phone menu, which closes at once). Next.js changes the address once the new page is
 *   ready, so the change is the end. A tap on the page already open starts none, since the address
 *   won't change; any other move whose address never changes ends after `FOLLOW_LIMIT_MS`, so the
 *   bar can never stay up for good.
 */

/** The longest a move that ends on an address change can keep the bar up */
export const FOLLOW_LIMIT_MS = 10_000

type Follow = { from: string; startedAt: number }

const pending = new Map<symbol, Follow | null>()
const listeners = new Set<() => void>()

const notify = () => listeners.forEach((listener) => listener())

const add = (follow: Follow | null) => {
  const token = Symbol('navigation')
  pending.set(token, follow)
  notify()
  return token
}

/** Marks a page move as started; call what it returns when it ends (calling it twice is harmless) */
export function beginNavigation(): () => void {
  const token = add(null)
  return () => {
    if (pending.delete(token)) notify()
  }
}

/** The address with the slash a path may end on taken off, so `/events/` and `/events` match */
const comparable = (url: URL) =>
  `${url.origin}${url.pathname.replace(/(.)\/$/, '$1')}${url.search}${url.hash}`

/**
 * Marks a page move from `from`, the address when it started, to `to` (the link's target, which may
 * be relative), that ends once the address changes. A link to the page already open starts nothing.
 */
export function followNavigation(from: string, to: string, now: number) {
  const start = new URL(from)
  if (comparable(new URL(to, start)) === comparable(start)) return
  add({ from, startedAt: now })
}

/**
 * Ends every followed move whose address has changed (`href`, the address now) or that has run past
 * `FOLLOW_LIMIT_MS`. The progress bar calls it while a move is on its way.
 */
export function settleNavigations(href: string, now: number) {
  let changed = false
  for (const [token, follow] of pending) {
    if (follow && (follow.from !== href || now - follow.startedAt >= FOLLOW_LIMIT_MS)) {
      pending.delete(token)
      changed = true
    }
  }
  if (changed) notify()
}

/** Forgets every move, for a page the browser brought back as it was left */
export function clearNavigations() {
  if (pending.size === 0) return
  pending.clear()
  notify()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
const isPending = () => pending.size > 0
const neverOnServer = () => false

/** True while any page move is on its way */
export function useNavigationPending() {
  return useSyncExternalStore(subscribe, isPending, neverOnServer)
}
