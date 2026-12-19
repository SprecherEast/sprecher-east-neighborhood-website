import type { Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import { bootPayload, requestAs } from '@/platform/payload/testing/inMemoryPayload'

import type * as Housekeeping from './housekeeping'

/*
 * The reset rule's lookup (#187, #1902) against real Payload on an in-memory SQLite database, for
 * the one state the contract can't seed: an account from before email verification was turned on,
 * whose `_verified` is empty (`null`). The rule withholds the reset email only while `_verified`
 * is `false`, so such an account still gets one. The contract's fake has no such account, since
 * the area's own model has only confirmed or not, so the case is held here, beside the query.
 */

let payload: Payload
let housekeeping: typeof Housekeeping

beforeAll(async () => {
  payload = (await bootPayload()).payload
  // Loaded after Payload boots: the config reads its environment when it is imported
  housekeeping = await import('./housekeeping')
}, 60_000)

/** An account at `email` whose `_verified` is stored as given, written past Payload's hooks. */
async function accountWith(email: string, verified: boolean | null) {
  const { id } = await payload.create({
    collection: 'users',
    data: { email, password: `${email}-password`, role: 'guest' },
    disableVerificationEmail: true,
    overrideAccess: true,
  })
  await payload.db.updateOne({ collection: 'users', id, data: { _verified: verified } })
  const stored = await payload.db.findOne<{ id: number; _verified?: boolean | null }>({
    collection: 'users',
    where: { id: { equals: id } },
  })
  expect(stored?._verified ?? null).toBe(verified)
}

describe('whether an account awaits confirmation, on Payload (#1902)', () => {
  it('says an account from before verification (`_verified` empty) awaits nothing', async () => {
    await accountWith('before-verification@example.com', null)
    await accountWith('unconfirmed@example.com', false)
    const req = await requestAs(payload)

    expect(await housekeeping.isAwaitingConfirmation('before-verification@example.com', req)).toBe(
      false,
    )
    // The same lookup does see an unconfirmed one, so the answer above is the rule's, not a miss
    expect(await housekeeping.isAwaitingConfirmation('unconfirmed@example.com', req)).toBe(true)
  })
})
