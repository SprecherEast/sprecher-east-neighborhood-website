import type { ItemId } from '@/platform/lib'

import { readsEveryRun } from './scopes'

/**
 * The run an item was reviewed from (#1698, the owner's decision of 2026-12-04): a caller that
 * publishes an item over MCP may name the run whose report it came from, such as a scheduled
 * scout's run. The server records it on the item only after checking it, and the run log then
 * keeps that run for as long as the item is published. Plain rules, with no CMS types.
 */

/** What the server found about the named run and the caller, as the rule reads it. */
export type SourceRunCheck = {
  /** The run named, or null when the caller named none. */
  named: string | null
  /**
   * The agent account that owns the run: `null` when the run has none, and `undefined` when no run
   * has that id (the run log's `ownerOf`).
   */
  runOwner: ItemId | null | undefined
  /** The caller's own agent account. */
  callerId: ItemId | null
  /** The scopes the caller's credential holds, as the server recorded them. */
  scopes: readonly string[]
}

/** What to do with a named run: nothing named, record it, or refuse it. */
export type SourceRunVerdict = 'none' | 'record' | 'refuse'

/**
 * A run may be named only when it exists and the caller may read it: it is the caller's own, or
 * the caller holds the `runs` scope, which reads every agent's runs. Anything else is refused, so
 * no caller can tie an item to a run it can't see, or to one that was never stored.
 */
export function judgeSourceRun({
  named,
  runOwner,
  callerId,
  scopes,
}: SourceRunCheck): SourceRunVerdict {
  if (named === null) return 'none'
  if (runOwner === undefined) return 'refuse'
  if (readsEveryRun(scopes)) return 'record'
  return callerId !== null && runOwner !== null && runOwner === callerId ? 'record' : 'refuse'
}
