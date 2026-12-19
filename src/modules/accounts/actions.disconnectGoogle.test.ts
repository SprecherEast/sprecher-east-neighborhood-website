import { beforeEach, describe, expect, it, vi } from 'vitest'

// The use case is replaced: this tests what the action does with what the caller sends
const useCases = vi.hoisted(() => ({ disconnectGoogle: vi.fn() }))
vi.mock('./application/disconnectGoogle', () => useCases)
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', async (importActual) => ({ ...(await importActual<object>()) }))
vi.mock('@payloadcms/next/auth', () => ({ login: vi.fn() }))

import { nextBackgroundTasks } from '@/platform/service/next'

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
    const { providerLinks, sessions, emails } = accountsAdapter
    expect(useCases.disconnectGoogle).toHaveBeenCalledExactlyOnceWith(
      { providerLinks, sessions, emails },
      nextBackgroundTasks,
    )
  })

  it('hands on what the use case answers, such as a request to log in again', async () => {
    useCases.disconnectGoogle.mockResolvedValue({ ok: false, failure: 'sign-in-again' })
    expect(await disconnectGoogle()).toEqual({ ok: false, failure: 'sign-in-again' })
  })
})
