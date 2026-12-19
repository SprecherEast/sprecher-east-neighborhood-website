import type { Payload } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { bootPayload } from '@/platform/payload/testing/inMemoryPayload'

import { idsNamingNothing } from '../testing/ids'
import { makeAccount as account, minutesAfter as minutes, newPasskey } from '../testing/passkeyStore'
import type * as AccountEmail from './accountEmail'
import type * as Passkeys from './passkeys'
import type * as SocialAccounts from './socialAccounts'

/**
 * The adapter's side of an id the core hands it that is no stored id (#1908): read back with the
 * adapter kit's `toStoredId`, it names nothing, so each read and write answers as for a missing
 * row without a query, and no text written like a stored id reaches another row. The port's side,
 * on both stores, is the contract's `contract/unknownIds.ts`.
 */

vi.mock('server-only', () => ({}))

let payload: Payload
let passkeys: typeof Passkeys
let socialAccounts: typeof SocialAccounts
let accountEmail: typeof AccountEmail

beforeAll(async () => {
  payload = (await bootPayload()).payload
  passkeys = await import('./passkeys')
  socialAccounts = await import('./socialAccounts')
  accountEmail = await import('./accountEmail')
}, 60_000)

describe('an id that is no stored id (#1908)', () => {
  it('is answered as a missing row without reaching the database', async () => {
    const accountId = await account(payload)
    const saved = await passkeys.savePasskey(newPasskey(accountId))
    if (!saved.saved) throw new Error('not saved')
    const passkeyId = saved.id
    const reads = (['find', 'findOne', 'count', 'updateOne', 'deleteMany'] as const).map((name) =>
      vi.spyOn(payload.db, name),
    )
    try {
      for (const account of idsNamingNothing(accountId)) {
        expect(await passkeys.listPasskeys(account)).toEqual([])
        expect(await passkeys.countPasskeys(account)).toBe(0)
        expect(await passkeys.findUserHandle(account)).toBeNull()
        expect(await passkeys.deleteOwnPasskey(account, passkeyId)).toBe(false)
        expect(await socialAccounts.findAccountById(account)).toBeNull()
        expect(await socialAccounts.hasLinkedSubject(account, 'google')).toBe(false)
        expect(await socialAccounts.linkSubject(account, 'google', 'g-nobody')).toBe(false)
        expect(await socialAccounts.unlinkSubject(account, 'google')).toBe(false)
        expect(await accountEmail.emailOfAccount(account)).toBeNull()
      }
      for (const id of idsNamingNothing(passkeyId)) {
        expect(await passkeys.findPasskeyById(id)).toBeNull()
        expect(await passkeys.recordPasskeyUse(id, 9, minutes(1))).toEqual({ counterRaised: false })
        expect(await passkeys.deleteOwnPasskey(accountId, id)).toBe(false)
      }
      for (const spy of reads) expect(spy).not.toHaveBeenCalled()
    } finally {
      for (const spy of reads) spy.mockRestore()
    }
  })
})
