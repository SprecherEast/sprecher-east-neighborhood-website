import { beforeEach, describe, expect, it, vi } from 'vitest'

// The use case is replaced: this tests what the action does with its input
const useCases = vi.hoisted(() => ({ removePasskey: vi.fn() }))
vi.mock('./application/removePasskey', () => useCases)
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', async (importActual) => ({ ...(await importActual<object>()) }))

import { nextBackgroundTasks, nextWebRequest } from '@/platform/service/next'

import { removePasskey } from './actions'
import { accountsAdapter } from './data/adapter'
import { testAccountId, testPasskeyId } from './testing/ids'

beforeEach(() => {
  useCases.removePasskey.mockReset().mockResolvedValue({ ok: true })
})

describe('removePasskey', () => {
  it('parses the input again and passes on only the passkey’s id, with the adapter’s ports and the Next.js background tasks', async () => {
    const passkeyId = testPasskeyId(12)
    const accountId = testAccountId(8)
    expect(await removePasskey({ passkeyId, accountId, userId: accountId })).toEqual({ ok: true })
    const { passkeys, sessions, emails } = accountsAdapter.on(nextWebRequest)
    expect(useCases.removePasskey).toHaveBeenCalledExactlyOnceWith(
      { passkeys, sessions, emails },
      expect.any(Date),
      { passkeyId },
      nextBackgroundTasks,
    )
  })

  it('hands on what the use case answers, such as a request to log in again', async () => {
    useCases.removePasskey.mockResolvedValue({ ok: false, failure: 'sign-in-again' })
    expect(await removePasskey({ passkeyId: testPasskeyId(12) })).toEqual({
      ok: false,
      failure: 'sign-in-again',
    })
  })

  it.each([
    ['nothing', undefined],
    ['text', 'hello'],
    ['no id', {}],
    ['an empty id', { passkeyId: '' }],
    ['an id as a number', { passkeyId: 12 }],
    ['an operator object', { passkeyId: { not_equals: 0 } }],
    ['an account without an id', { accountId: testAccountId(7) }],
  ])('refuses %s with the one failure, calling nothing', async (_name, input) => {
    expect(await removePasskey(input)).toEqual({ ok: false, failure: 'failed' })
    expect(useCases.removePasskey).not.toHaveBeenCalled()
  })
})
