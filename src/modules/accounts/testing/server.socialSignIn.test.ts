import { beforeEach, describe, expect, it, vi } from 'vitest'

// The use cases are replaced: this tests what `server.ts` hands a provider sign-in and what it
// answers the `/auth/` routes (#1898, #1904). It reads the time, whether the provider has keys and
// the site's own address itself, and turns the outcome into the route's address. It hands in the
// return address as a function the use case calls inside its failure handling, so a site address
// that is set wrong ends as a failed sign-in, as on the routes before.
const useCases = vi.hoisted(() => ({ startSocialSignIn: vi.fn(), finishSocialSignIn: vi.fn() }))
vi.mock('../application/socialSignIn', () => useCases)
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', async (importActual) => ({ ...(await importActual<object>()) }))

import { nextBackgroundTasks, nextWebRequest } from '@/platform/service/next'

import { accountsAdapter } from '../data/adapter'
import { finishSocialSignIn, getEnabledSocialProviders, startSocialSignIn } from '../server'
import { SITE_ADDRESS, switchGoogleOn } from './googleFixtures'
import { expectLiveClock } from './liveClock'

const { providers, signInFlows, accounts, providerLinks, pendingLinks, sessions, emails } =
  accountsAdapter.on(nextWebRequest)
const NOW = new Date('2026-12-05T12:00:00.000Z')

beforeEach(() => {
  useCases.startSocialSignIn.mockReset()
  useCases.finishSocialSignIn.mockReset()
  vi.stubEnv('NEXT_PUBLIC_SERVER_URL', SITE_ADDRESS)
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  return () => vi.useRealTimers()
})

describe('startSocialSignIn', () => {
  it('hands in the adapter, the server’s clock, the keys and the site’s return address', async () => {
    switchGoogleOn()
    useCases.startSocialSignIn.mockResolvedValue({ kind: 'link-not-started' })
    const link = { link: true, fromAnotherSite: false }

    expect(await startSocialSignIn('google', '10.0.0.1', link)).toBe('/account')
    expect(useCases.startSocialSignIn).toHaveBeenCalledExactlyOnceWith(
      { providers, signInFlows, sessions, providerLinks },
      NOW,
      'google',
      { on: true, returnAddress: expect.any(Function) },
      '10.0.0.1',
      link,
    )
    const { returnAddress } = useCases.startSocialSignIn.mock.calls[0]?.[3]
    expect(returnAddress()).toEqual(new URL(`${SITE_ADDRESS}/auth/google/callback`))
  })

  it('leaves building the return address to the use case, so a wrong site address fails there', async () => {
    switchGoogleOn()
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'example.org')
    useCases.startSocialSignIn.mockResolvedValue({ kind: 'sign-in-refused', failure: 'failed' })

    expect(await startSocialSignIn('google', null)).toBe('/login?social=failed')
    const { returnAddress } = useCases.startSocialSignIn.mock.calls[0]?.[3]
    expect(returnAddress).toThrow(TypeError)
  })

  it('says the provider is off when its keys aren’t set, and shows it nowhere', async () => {
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '')
    useCases.startSocialSignIn.mockResolvedValue({ kind: 'sign-in-refused', failure: 'failed' })

    expect(await startSocialSignIn('google', null)).toBe('/login?social=failed')
    expect(useCases.startSocialSignIn.mock.calls[0]?.[3]).toMatchObject({ on: false })
    expect(getEnabledSocialProviders()).toEqual([])
  })

  it('sends the person on to the provider’s own page', async () => {
    switchGoogleOn()
    const url = new URL('https://accounts.google.com/o/oauth2/auth?state=s')
    useCases.startSocialSignIn.mockResolvedValue({ kind: 'to-provider', url })

    expect(await startSocialSignIn('google', null)).toBe(url.href)
    expect(getEnabledSocialProviders()).toEqual(['google'])
  })
})

describe('finishSocialSignIn', () => {
  it('hands in the answer on the site’s own address, the clock and the Next.js background tasks', async () => {
    useCases.finishSocialSignIn.mockResolvedValue({ kind: 'link-ended', result: 'linked' })

    expect(await finishSocialSignIn('google', '?code=c&state=s', '10.0.0.1')).toBe(
      '/account?social=linked',
    )
    expect(useCases.finishSocialSignIn).toHaveBeenCalledExactlyOnceWith(
      { providers, signInFlows, accounts, providerLinks, pendingLinks, sessions, emails },
      expect.any(Function),
      'google',
      expect.any(Function),
      '10.0.0.1',
      nextBackgroundTasks,
    )
    const [, clock, , answer] = useCases.finishSocialSignIn.mock.calls[0] ?? []
    expect(answer()).toEqual(new URL(`${SITE_ADDRESS}/auth/google/callback?code=c&state=s`))
    // Read anew each time: the note to a connect is dated when it is sent
    expectLiveClock(clock)
  })

  it('leaves building the answer’s address to the use case, after it uses up the flow', async () => {
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'example.org')
    useCases.finishSocialSignIn.mockResolvedValue({ kind: 'link-ended', result: 'failed' })

    expect(await finishSocialSignIn('google', '?code=c', null)).toBe('/account?social=failed')
    const answer = useCases.finishSocialSignIn.mock.calls[0]?.[3]
    expect(answer).toThrow(TypeError)
  })

  it('answers the address of each way a sign-in ends', async () => {
    const ends = [
      [{ kind: 'signed-in' }, '/account'],
      [{ kind: 'ask-password', provider: 'google' }, '/auth/google/connect'],
      [{ kind: 'sign-in-refused', failure: 'unavailable' }, '/login?social=unavailable'],
    ] as const
    for (const [outcome, address] of ends) {
      useCases.finishSocialSignIn.mockResolvedValueOnce(outcome)
      expect(await finishSocialSignIn('google', '', null)).toBe(address)
    }
  })
})
