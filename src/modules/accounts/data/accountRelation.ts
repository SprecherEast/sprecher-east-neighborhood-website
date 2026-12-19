import { toItemId } from '@/platform/payload/storedId'

import type { AccountId } from '../domain/ids'

/** A relationship to an account as the database adapter returns it: the id, or the row. */
export type AccountRelation = number | { id: number } | null | undefined

/** The account's id from a relationship, as the core's id, or null when there is none. */
export const toAccountId = (account: AccountRelation): AccountId | null =>
  account === null || account === undefined
    ? null
    : toItemId(typeof account === 'object' ? account.id : account)
