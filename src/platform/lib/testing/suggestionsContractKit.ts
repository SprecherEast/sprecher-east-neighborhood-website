import type { SuggestedItem, Suggestions } from '../suggestions'

/*
 * What the suggestion contract's parts share (#1870): the harness a store provides, the filings the
 * cases use and the helper that stores the first suggestion.
 */

/** A store under test, and the items to put in it. */
export type SuggestionsHarness<
  Suggestion extends SuggestedItem,
  Draft extends { title: string },
  Changes extends { title?: string },
> = {
  /** A new, empty store. */
  create(): Promise<Suggestions<Suggestion, Draft, Changes>>
  /** The nth suggestion: each has its own source id, fingerprint and title. */
  suggestion(n: number): Suggestion
  /** A suggestion the store's own checks refuse. */
  refusable(n: number): Suggestion
  /** A change to a draft that gives it this title. */
  retitle(title: string): Changes
  /**
   * Markdown the store reads, Markdown it can't, and Markdown with a chart, fact tabs holding a
   * timeline, and section tabs, which it writes back exactly as it read it.
   */
  markdown: { readable: string; unreadable: string; rich: string }
}

export const FILING = {
  publish: false,
  decision: 'Held for review.',
  agentRunId: 'run-1',
  sourceRunId: null,
}
export const PUBLISHING = { ...FILING, publish: true, decision: 'Published by the rule.' }

/** The store, and the first suggestion in it, filed as `filing`. */
export async function storedFirst<
  Suggestion extends SuggestedItem,
  Draft extends { title: string },
  Changes extends { title?: string },
>(harness: SuggestionsHarness<Suggestion, Draft, Changes>, filing: typeof FILING = FILING) {
  const store = await harness.create()
  const answer = await store.intake.store(harness.suggestion(1), filing)
  if (answer.status !== 'stored') throw new Error(`not stored: ${answer.status}`)
  return { store, id: answer.id, answer }
}
