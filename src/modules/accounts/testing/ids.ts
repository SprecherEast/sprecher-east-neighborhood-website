import type { AccountId, PasskeyId } from '../domain/ids'

/**
 * The id a test store gives its `n`-th account: the one place tests make Accounts ids (#1834). It
 * is the kernel's opaque text, written as the Payload adapter writes a stored row's id (#1908), so
 * the in-memory fakes and the adapter hand out ids of the same shape.
 */
export const testAccountId = (n: number): AccountId => String(n)

/** The id a test store gives its `n`-th passkey, on the same terms as `testAccountId` (#1890). */
export const testPasskeyId = (n: number): PasskeyId => String(n)

/**
 * The stored row a test id names, for a test against real Payload that reads or writes the row
 * itself, as the adapter does with `toStoredId` (#1908).
 */
export const testStoredId = (id: AccountId | PasskeyId): number => Number(id)

/**
 * Text no store gives as an id, for the contract's case that such an id names nothing (#1908):
 * an id is the store's to make, so these are answered as a missing item, never an error. `near`
 * adds ones written like a given id but not as the store writes it, such as with a leading zero.
 */
export const idsNamingNothing = (near: AccountId | PasskeyId): string[] => [
  '',
  'not-an-id',
  '0',
  '-1',
  `0${near}`,
  `${near}.0`,
  ` ${near}`,
  `${near}e0`,
]
