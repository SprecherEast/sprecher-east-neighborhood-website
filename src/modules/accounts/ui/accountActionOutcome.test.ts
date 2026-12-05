import { describe, expect, it } from 'vitest'

import { accountActionOutcome } from './accountActionOutcome'

describe('accountActionOutcome', () => {
  it('names the success when the action worked', async () => {
    expect(await accountActionOutcome(async () => ({ ok: true }), 'removed')).toBe('removed')
  })

  it('passes on the fixed failure code', async () => {
    const send = async () => ({ ok: false as const, failure: 'sign-in-again' as const })
    expect(await accountActionOutcome(send, 'removed')).toBe('sign-in-again')
  })

  it('is offline when the request gets no answer', async () => {
    const send = async () => {
      throw new TypeError('Failed to fetch')
    }
    expect(await accountActionOutcome(send, 'removed')).toBe('offline')
  })
})
