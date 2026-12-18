import type { AccountId, PasskeyId } from '../domain/ids'

/**
 * The id a test store gives its `n`-th account: the one place tests make Accounts ids, so the step
 * that makes them the kernel's `ItemId` changes only this helper (#1834).
 */
export const testAccountId = (n: number): AccountId => n

/** The id a test store gives its `n`-th passkey, on the same terms as `testAccountId` (#1890). */
export const testPasskeyId = (n: number): PasskeyId => n
