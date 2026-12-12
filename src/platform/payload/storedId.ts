import type { ItemId } from '@/platform/lib/itemId'
import { parseCursorId } from '@/platform/lib/cursor'

/*
 * Payload's ids and the kernel's opaque `ItemId` (decision 0026 §3.2, #1826): the database keeps a
 * positive integer, and the core gets it as text. The adapters translate here, at the edge, both
 * ways: the core never does arithmetic on an id, and an id that is no stored id names nothing.
 */

/** A stored id (or one already text, as a hook may get it) as the core's id. */
export const toItemId = (stored: number | string): ItemId => String(stored)

/**
 * The stored id `id` names, or `null` when it can't be one (empty, not a whole positive number,
 * written another way than the store writes it): a query then treats it as no item. The rule is
 * the keyset cursor's, whose id is the same stored id.
 */
export const toStoredId = (id: ItemId): number | null => parseCursorId(id)
