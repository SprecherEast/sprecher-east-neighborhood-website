import { createLocalReq, type Payload } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { bootPayload } from '@/platform/payload/testing/inMemoryPayload'

import { idsNamingNothing } from '../testing/ids'
import {
  makeAccount as account,
  minutesAfter as minutes,
  newPasskey,
  NOW as now,
} from '../testing/passkeyStore'
import type * as AccountEmail from './accountEmail'
import type * as Housekeeping from './housekeeping'
import type * as Challenges from './passkeyChallenges'
import type * as Passkeys from './passkeys'
import type * as SignUp from './signUp'
import type * as SocialAccounts from './socialAccounts'

/**
 * The adapter's side of an id the core hands it that is no stored id (#1908): read back with the
 * adapter kit's `toStoredId`, it names nothing, so each read and write answers as for a missing
 * row without a query, and no text written like a stored id reaches another row. A write that only
 * takes ids from the store or the session throws, or does nothing, before any write: none reaches
 * the database with no account, which would make a row for no one or, as a filter, match the rows
 * that have none. The port's side, on both stores, is the contract's `contract/unknownIds.ts`.
 * Starting a session for such an id reads no row and sets no cookie: that case sits with the
 * session's other cookie checks, in `session.startSessionFor.payload.test.ts`.
 */

vi.mock('server-only', () => ({}))

let payload: Payload
let passkeys: typeof Passkeys
let socialAccounts: typeof SocialAccounts
let accountEmail: typeof AccountEmail
let housekeeping: typeof Housekeeping
let challenges: typeof Challenges
let signUp: typeof SignUp

beforeAll(async () => {
  payload = (await bootPayload()).payload
  passkeys = await import('./passkeys')
  socialAccounts = await import('./socialAccounts')
  accountEmail = await import('./accountEmail')
  housekeeping = await import('./housekeeping')
  challenges = await import('./passkeyChallenges')
  signUp = await import('./signUp')
}, 60_000)

/** Spies on Payload's writes, both its own and the database adapter's, for one case. */
function spyOnWrites() {
  const spies = [
    vi.spyOn(payload, 'create'),
    ...(['create', 'updateOne', 'deleteMany'] as const).map((name) => vi.spyOn(payload.db, name)),
  ]
  return {
    expectNone: () => {
      for (const spy of spies) expect(spy).not.toHaveBeenCalled()
    },
    restore: () => {
      for (const spy of spies) spy.mockRestore()
    },
  }
}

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

  it('forgets nothing for an account it names, not even a sign-in challenge naming no account', async () => {
    const accountId = await account(payload)
    // A sign-in's challenge is made before anyone is known: its row has no account, which a
    // delete by an account of null would match
    const id = await challenges.createChallenge({
      purpose: 'sign-in',
      challenge: 'sign-in-in-flight',
      accountId: null,
      now,
    })
    const req = await createLocalReq({}, payload)
    const writes = spyOnWrites()
    try {
      for (const named of idsNamingNothing(accountId)) {
        await housekeeping.forgetPasskeysOf(named, req)
      }
      writes.expectNone()
    } finally {
      writes.restore()
    }
    expect(await challenges.takeChallenge({ id, purpose: 'sign-in', now })).toMatchObject({
      challenge: 'sign-in-in-flight',
      accountId: null,
    })
  })

  const writesForAnAccount: [string, (named: string) => Promise<unknown>][] = [
    [
      'an add’s challenge, refused',
      async (named) =>
        expect(
          challenges.createChallenge({ purpose: 'add', challenge: 'c', accountId: named, now }),
        ).rejects.toThrow('A challenge names no account'),
    ],
    [
      'a passkey, refused',
      async (named) =>
        expect(passkeys.savePasskey(newPasskey(named))).rejects.toThrow(
          'No account to hold the passkey',
        ),
    ],
    [
      'a user handle, refused',
      async (named) =>
        expect(passkeys.getOrCreateUserHandle(named)).rejects.toThrow(
          'No account to hold a passkey user handle',
        ),
    ],
    [
      'the link that confirmed it, not recorded',
      async (named) =>
        expect(signUp.recordVerifiedToken(named, 'a-link-token')).resolves.toBeUndefined(),
    ],
  ]

  it.each(writesForAnAccount)('writes nothing for an account it names: %s', async (_, write) => {
    const accountId = await account(payload)
    const writes = spyOnWrites()
    try {
      for (const named of idsNamingNothing(accountId)) await write(named)
      writes.expectNone()
    } finally {
      writes.restore()
    }
  })
})
