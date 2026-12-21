import type { Where } from 'payload'

import type { ItemId } from '@/platform/lib/itemId'
import { parseCursorId } from '@/platform/lib/cursor'

/*
 * Payload's ids and the kernel's opaque `ItemId` (decision 0026 §3.2, #1826): the database keeps a
 * positive integer, and the core gets it as text. The adapters translate here, at the edge, both
 * ways: the core never does arithmetic on an id, and an id that is no stored id names nothing.
 */

/**
 * Whether `value` is a stored id as the database keeps it, a whole number above zero: for a row id
 * read from where the store wrote it, such as a signed cookie, before it is used (#1338, #1908).
 */
export const isStoredId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0

/** A stored id (or one already text, as a hook may get it) as the core's id. */
export const toItemId = (stored: number | string): ItemId => String(stored)

/**
 * The stored id `id` names, or `null` when it can't be one (empty, not a whole positive number,
 * written another way than the store writes it): a query then treats it as no item. The rule is
 * the keyset cursor's, whose id is the same stored id.
 */
export const toStoredId = (id: ItemId): number | null => parseCursorId(id)

/**
 * The stored ids `ids` name, in order; an id that names no stored item is dropped, so a query
 * built from the rest never reaches a row the core didn't name.
 */
export const toStoredIds = (ids: readonly ItemId[]): number[] =>
  ids.flatMap((id) => toStoredId(id) ?? [])

/**
 * A filter no stored row meets, since every row has an id: for a query whose ids all named
 * nothing, so it lists nothing rather than dropping the condition and listing everything.
 */
export const MATCHES_NO_ROW: Where = { id: { exists: false } }
