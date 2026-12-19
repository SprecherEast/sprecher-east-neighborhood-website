import type { ItemId } from '@/platform/lib'

/**
 * The ids that cross the Accounts ports (decision 0026 §3.2, #1834, #1908): the kernel's opaque
 * `ItemId`, as in Events (#1826). An account's id is text the store gave; the core never builds
 * one or reads a number into it, only hands back what the store gave, and a store treats an id it
 * never gave as naming nothing. The Payload adapter translates at its edge (`toItemId` and
 * `toStoredId` in the adapter kit).
 */
export type AccountId = ItemId

/** A saved passkey's id, on the same terms as `AccountId` (#1890, #1908). */
export type PasskeyId = ItemId
