import type { ItemId } from '@/platform/lib/itemId'

import type { ConfirmationStore, NewLink } from '../domain/ports'

/*
 * What the storage port's contract cases share (`confirmationStoreContract.ts`,
 * `confirmationStoreRetentionCases.ts`): the harness a store runs them with, and the records,
 * times and links they use.
 */

/** A confirmation to store, with the token of its link. */
export type SeedConfirmation = {
  email: string
  token: string
  confirmedAt?: string | null
  tokenExpiresAt?: string | null
  /** When its newest link was sent. */
  lastSentAt?: string | null
}

/** A store under test: `seed` replaces everything it holds. */
export type ConfirmationStoreHarness = {
  seed(
    records: SeedConfirmation[],
  ): Promise<{ store: ConfirmationStore; ids: Record<string, ItemId> }>
}

export const ANA = 'ana@example.com'
export const BEN = 'ben@example.com'
export const CY = 'cy@example.com'
export const ANA_TOKEN = 'a'.repeat(43)
export const BEN_TOKEN = 'b'.repeat(43)
export const NEWER_TOKEN = 'c'.repeat(43)
export const CONFIRMED_AT = '2026-12-01T10:00:00.000Z'
export const EXPIRES_AT = '2026-12-02T10:00:00.000Z'
export const CLICKED_AT = '2026-12-01T12:00:00.000Z'
export const LATER = '2026-12-01T13:00:00.000Z'
/** A millisecond after `iso`. */
export const justAfter = (iso: string) => new Date(Date.parse(iso) + 1).toISOString()
/** A first link for an address: the window starts with it. */
export const FIRST_LINK: NewLink = {
  sendCount: 1,
  sendWindowStart: CLICKED_AT,
  expiresAt: EXPIRES_AT,
  sentAt: CLICKED_AT,
}
/** A later link in the same window. */
export const NEXT_LINK: NewLink = {
  sendCount: 2,
  sendWindowStart: CLICKED_AT,
  expiresAt: '2026-12-02T13:00:00.000Z',
  sentAt: LATER,
}
