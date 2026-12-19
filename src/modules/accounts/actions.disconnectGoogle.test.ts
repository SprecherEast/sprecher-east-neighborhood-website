import { beforeEach, describe, expect, it, vi } from 'vitest'

// The use case is replaced: this tests what the action does with what the caller sends
const useCases = vi.hoisted(() => ({ disconnectGoogle: vi.fn() }))
vi.mock('./application/disconnectGoogle', () => useCases)
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', async (importActual) => ({ ...(await importActual<object>()) }))

import { nextBackgroundTasks, nextWebRequest } from '@/platform/service/next'

import { disconnectGoogle } from './actions'
import { accountsAdapter } from './data/adapter'

beforeEach(() => {
  useCases.disconnectGoogle.mockReset().mockResolvedValue({ ok: true })
})

describe('disconnectGoogle (#1353)', () => {
  it('takes no input, so a caller can’t name an account', async () => {
    const call = disconnectGoogle as (...args: unknown[]) => ReturnType<typeof disconnectGoogle>
    expect(await call({ accountId: 8 })).toEqual({ ok: true })
    // Only the adapter's ports and the Next.js background tasks the note goes out through
    const { providerLinks, sessions, emails } = accountsAdapter.on(nextWebRequest)
    expect(useCases.disconnectGoogle).toHaveBeenCalledExactlyOnceWith(
      { providerLinks, sessions, emails },
      expect.any(Date),
      nextBackgroundTasks,
    )
  })

  it('hands the use case the server’s own clock, never a time from the caller', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-05T12:00:00.000Z'), toFake: ['Date'] })
    try {
      const call = disconnectGoogle as (...args: unknown[]) => ReturnType<typeof disconnectGoogle>
      await call({ now: '2000-01-01T00:00:00.000Z' })
      expect(useCases.disconnectGoogle.mock.calls[0]?.[1]).toEqual(
        new Date('2026-12-05T12:00:00.000Z'),
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('hands on what the use case answers, such as a request to log in again', async () => {
    useCases.disconnectGoogle.mockResolvedValue({ ok: false, failure: 'sign-in-again' })
    expect(await disconnectGoogle()).toEqual({ ok: false, failure: 'sign-in-again' })
  })
})
