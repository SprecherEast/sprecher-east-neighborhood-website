/**
 * The ids that cross the Accounts ports (decision 0026 §3.2, #1834). An account's id is the
 * store's own number until the ids step makes it the kernel's opaque `ItemId`; the core never
 * builds one, only hands back what the store gave, and a store treats an id it never gave as
 * naming nothing.
 */
export type AccountId = number

/** A saved passkey's id, the store's own number on the same terms as `AccountId` (#1890). */
export type PasskeyId = number
