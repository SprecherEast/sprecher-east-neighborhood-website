import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ConfirmationStore } from '../domain/ports'
import { fakeConfirmation, inMemoryConfirmationStore } from '../testing/inMemoryConfirmationStore'
import { getConfirmationLinkStatus } from './getConfirmationLinkStatus'

const TOKEN = 'a'.repeat(43)
const NOW = Date.parse('2026-12-10T12:00:00.000Z')
const iso = (ms: number) => new Date(ms).toISOString()

const storeHolding = (fields: { confirmedAt: string | null; tokenExpiresAt: string | null }) =>
  inMemoryConfirmationStore([
    { token: TOKEN, confirmation: fakeConfirmation({ id: '1', ...fields }) },
  ])

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('getConfirmationLinkStatus (#391)', () => {
  it('says a confirmed address’s link is already confirmed', async () => {
    const store = storeHolding({ confirmedAt: iso(NOW - 1000), tokenExpiresAt: null })
    expect(await getConfirmationLinkStatus(store, NOW, TOKEN)).toBe('already-confirmed')
  })

  it('leaves a link still to confirm pending', async () => {
    const store = storeHolding({ confirmedAt: null, tokenExpiresAt: iso(NOW + 60_000) })
    expect(await getConfirmationLinkStatus(store, NOW, TOKEN)).toBe('pending')
  })

  it('says a link past its lifetime has expired, by the time it is given', async () => {
    const store = storeHolding({ confirmedAt: null, tokenExpiresAt: iso(NOW + 60_000) })
    expect(await getConfirmationLinkStatus(store, NOW + 60_000, TOKEN)).toBe('expired')
  })

  it('says a link no record holds isn’t valid', async () => {
    expect(await getConfirmationLinkStatus(inMemoryConfirmationStore(), NOW, TOKEN)).toBe('invalid')
  })

  it('says a link a newer one replaced isn’t valid', async () => {
    const store = storeHolding({ confirmedAt: null, tokenExpiresAt: iso(NOW + 60_000) })
    await store.replaceLink('1', {
      sendCount: 2,
      sendWindowStart: iso(NOW),
      expiresAt: iso(NOW + 60_000),
      sentAt: iso(NOW),
    })
    expect(await getConfirmationLinkStatus(store, NOW, TOKEN)).toBe('invalid')
  })

  it('never hands back the address', async () => {
    const store = storeHolding({ confirmedAt: iso(NOW - 1000), tokenExpiresAt: null })
    const status = await getConfirmationLinkStatus(store, NOW, TOKEN)
    expect(JSON.stringify(status)).not.toContain('@')
  })

  it.each([[undefined], ['short'], [[TOKEN]]])(
    'reads nothing for a token that can’t be ours (%j)',
    async (value) => {
      const findByLinkToken = vi.fn()
      expect(await getConfirmationLinkStatus({ findByLinkToken }, NOW, value)).toBe('invalid')
      expect(findByLinkToken).not.toHaveBeenCalled()
    },
  )

  it('falls back to the Confirm button when the read fails, logging only the error’s kind', async () => {
    const store: Pick<ConfirmationStore, 'findByLinkToken'> = {
      findByLinkToken: () => Promise.reject(new TypeError('db ana@example.com')),
    }
    expect(await getConfirmationLinkStatus(store, NOW, TOKEN)).toBe('pending')
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      'Reading a confirmation link failed on the server (TypeError)',
    )
  })
})
