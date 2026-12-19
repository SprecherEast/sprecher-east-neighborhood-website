/**
 * The ids that cross the Accounts ports (decision 0026 §3.2, #1834). An account's id is the
 * store's own number until the ids step makes it the kernel's opaque `ItemId`; the core never
 * builds one, only hands back what the store gave, and a store treats an id it never gave as
 * naming nothing.
 */
export type AccountId = number

/**
 * Whether `value` can be an account's id: a whole number above zero, as the store numbers its rows
 * (#1338, #1902). It says nothing of whether an account has it; a store answers that.
 */
export const isAccountId = (value: unknown): value is AccountId =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0

/** A saved passkey's id, the store's own number on the same terms as `AccountId` (#1890). */
export type PasskeyId = number
