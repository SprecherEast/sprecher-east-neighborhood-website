'use client'

import { useSyncExternalStore } from 'react'

/*
 * Which page moves are still on their way (#1966): a link that is loading its page, and later a move
 * started from code (#1967), each adds a token here and takes it away when it ends. The progress bar
 * reads one yes or no from it. A token, not a count, so that a move cleared when the browser restores
 * the page from its back and forward cache can end later without pushing the count below zero.
 */
const pending = new Set<symbol>()
const listeners = new Set<() => void>()

const notify = () => listeners.forEach((listener) => listener())

/** Marks a page move as started; call what it returns when it ends (calling it twice is harmless) */
export function beginNavigation(): () => void {
  const token = Symbol('navigation')
  pending.add(token)
  notify()
  return () => {
    if (pending.delete(token)) notify()
  }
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
