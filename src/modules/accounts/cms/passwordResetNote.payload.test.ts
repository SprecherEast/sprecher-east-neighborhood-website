import type { Payload } from 'payload'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  bootPayload,
  createAccount,
  signIn,
  type Account,
} from '@/platform/payload/testing/inMemoryPayload'

import { testAccountId, testStoredId } from '../testing/ids'
import { newPasskey } from '../testing/passkeyStore'

/**
 * A real password reset (#1353, decision 0020), with real Payload on in-memory SQLite: it ends
 * every session, keeps the Google link and the passkeys (the owner's choice, 2026-12-05), and the
 * collection's own hook mails the account what can still log in.
 */
vi.mock('server-only', () => ({}))

let payload: Payload
let ada: Account
let sendEmail: ReturnType<typeof vi.fn>

beforeAll(async () => {
  payload = (await bootPayload()).payload
  await createAccount(payload, 'admin', 'first')
  ada = await createAccount(payload, 'guest', 'ada')
}, 60_000)

beforeEach(() => {
  sendEmail = vi.fn().mockResolvedValue(undefined)
  payload.sendEmail = sendEmail as never
})

/** A reset token on the account, as the forgot-password email would carry. */
const issueToken = async (account: Account, token: string) => {
  await payload.db.updateOne({
    collection: 'users',
    id: account.id,
    data: {
      resetPasswordToken: token,
      resetPasswordExpiration: new Date(Date.now() + 60 * 60_000).toISOString(),
    },
  })
}

// Access on, as the site's reset page and `POST /api/users/reset-password` run it, so the hook
// sees the result after the read access rules
const reset = (token: string) =>
  payload.resetPassword({
    collection: 'users',
    data: { token, password: 'a-brand-new-password-1' },
    overrideAccess: false,
  })

const row = async (account: Account) =>
  (await payload.db.findOne({
    collection: 'users',
    where: { id: { equals: account.id } },
  })) as { googleSub?: string | null; sessions?: unknown[] } | null

describe('a password reset (#1353)', () => {
  it('keeps Google and passkeys, ends every session, and mails what can still log in', async () => {
    await payload.db.updateOne({ collection: 'users', id: ada.id, data: { googleSub: 'g-ada' } })
    const { accountId, ...passkey } = newPasskey(testAccountId(ada.id), { label: 'Work laptop' })
    await payload.create({
      collection: 'passkeys',
      data: { ...passkey, account: testStoredId(accountId) },
      overrideAccess: true,
    })
    await signIn(payload, ada)
    const before = ((await row(ada))?.sessions ?? []) as Array<{ id: string }>
    expect(before.length).toBeGreaterThan(0)
    await issueToken(ada, 'token-1')

    await reset('token-1')

    const after = await row(ada)
    expect(after?.googleSub).toBe('g-ada')
    const { totalDocs } = await payload.db.count({
      collection: 'passkeys',
      where: { account: { equals: ada.id } },
    })
    expect(totalDocs).toBe(1)
    // Every earlier session is gone; Payload starts one of its own, for which the site sets no cookie
    const left = ((after?.sessions ?? []) as Array<{ id: string }>).map((s) => s.id)
    expect(left.some((id) => before.some((s) => s.id === id))).toBe(false)
    expect(sendEmail).toHaveBeenCalledOnce()
    const mail = sendEmail.mock.calls[0]?.[0]
    expect(mail).toMatchObject({ to: 'ada@example.com', subject: 'Your password was reset' })
    expect(mail.text.split('\n')).toContain('Google')
    expect(mail.text).toMatch(/Passkey “Work laptop”, added /)
  })

  it('sends nothing when the token is wrong', async () => {
    await expect(reset('no-such-token')).rejects.toThrow()
    expect(sendEmail).not.toHaveBeenCalled()
  })
})
