import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { passwordResetNote } from './passwordResetNote'

// The note after a password reset (#1353): read from the database adapter, sent from Payload's
// own hook, so a reset from the site's page or from `/admin` both send it.

const findOne = vi.fn()
const find = vi.fn()
const sendEmail = vi.fn()
const error = vi.fn()
const req = {
  payload: { db: { findOne, find }, sendEmail, logger: { error } },
} as unknown as PayloadRequest
const result = { token: 't', user: { id: 7, email: 'ada@example.com' } }
const run = (operation: string, out: unknown = result) =>
  passwordResetNote({
    args: {} as never,
    collection: {} as never,
    operation: operation as never,
    req,
    result: out as never,
  })

beforeEach(() => {
  findOne.mockReset().mockResolvedValue({ id: 7, email: 'ada@example.com', googleSub: 'g-1' })
  find.mockReset().mockResolvedValue({
    docs: [{ id: 3, label: 'My phone', createdAt: '2026-11-01T15:00:00.000Z' }],
  })
  sendEmail.mockReset().mockResolvedValue(undefined)
  error.mockReset()
})

describe('passwordResetNote (#1353)', () => {
  it('emails the account what can still log in, and hands back Payload’s result unchanged', async () => {
    expect(await run('resetPassword')).toBe(result)
    expect(findOne).toHaveBeenCalledWith({ collection: 'users', where: { id: { equals: 7 } } })
    expect(find).toHaveBeenCalledWith({
      collection: 'passkeys',
      where: { account: { equals: 7 } },
      sort: 'createdAt',
      pagination: false,
    })
    const mail = sendEmail.mock.calls[0]?.[0]
    expect(mail.to).toBe('ada@example.com')
    expect(mail.subject).toBe('Your password was reset')
    expect(mail.text.split('\n')).toContain('Google')
    expect(mail.text).toContain('Passkey “My phone”, added Nov 1, 2026')
  })

  it('says only the password logs in when nothing else is on the account', async () => {
    findOne.mockResolvedValue({ id: 7, email: 'ada@example.com', googleSub: null })
    find.mockResolvedValue({ docs: [] })
    await run('resetPassword')
    expect(sendEmail.mock.calls[0]?.[0].text).toMatch(/Only your new password can log in/)
  })

  it.each(['login', 'forgotPassword', 'update', 'create'])(
    'does nothing after %s',
    async (operation) => {
      expect(await run(operation)).toBe(result)
      expect(findOne).not.toHaveBeenCalled()
      expect(sendEmail).not.toHaveBeenCalled()
    },
  )

  it.each([
    ['no user in the result', { token: 't' }, { email: 'a@example.com' }],
    ['an account that is gone', result, null],
    ['an account without an address', result, { email: '' }],
  ])('sends nothing for %s', async (_name, out, account) => {
    findOne.mockResolvedValue(account)
    await run('resetPassword', out)
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('never throws when the note fails: the password is already reset', async () => {
    sendEmail.mockRejectedValue(new Error('smtp refused ada@example.com'))
    expect(await run('resetPassword')).toBe(result)
    find.mockRejectedValue(new Error('db down'))
    expect(await run('resetPassword')).toBe(result)
    expect(error).toHaveBeenCalledTimes(2)
    expect(error).toHaveBeenCalledWith('Password reset note failed (Error)')
  })
})
