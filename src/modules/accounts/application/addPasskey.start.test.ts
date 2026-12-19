import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_PASSKEY_LABEL, MAX_PASSKEYS_PER_ACCOUNT } from '../domain/passkeys'
import { PASSKEY_OPTIONS_LIMITS } from '../domain/requestLimits'
import { RECENT_SIGN_IN_WINDOW_MS } from '../domain/signInSession'
import { addPasskeyWorld, NOW, type AddPasskeyWorld } from '../testing/addPasskeyFakes'
import { ACCOUNTS, ADA, GRACE } from '../testing/contract/fixtures'
import { newPasskey, TEST_RELYING_PARTY } from '../testing/passkeyFixtures'
import { startAddPasskey } from './addPasskey'

// The first step of adding a passkey on the fakes (#1891): who may ask for options and what each
// refusal answers. The second step is `addPasskey.finish.test.ts`. The limits count across the
// tests of this file, so each test that passes them signs in accounts no other test uses.

/** The `n`-th neighbor for the limits: each asks once, or one asks many times. */
const neighbor = (n: number) => ({
  email: `neighbor-${n}@example.com`,
  password: `neighbor-${n}-password-for-tests`,
})
const CROWD = Array.from({ length: 14 }, (_, n) => neighbor(n))

let world: AddPasskeyWorld

/** Whether the browser the store answers holds an adding challenge now; uses it up. */
const holdsChallenge = async () =>
  (await world.store.challenges.takeForThisBrowser({ purpose: 'add', now: new Date() })) !== null

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  world = addPasskeyWorld([...ACCOUNTS, ...CROWD])
})
afterEach(() => {
  vi.useRealTimers()
})

describe('startAddPasskey', () => {
  it('gives the ceremony’s options for the session’s own account, issuing a challenge tied to this browser', async () => {
    const grace = await world.signIn(GRACE)
    world.store.passkeys.add(newPasskey(grace))
    const ada = await world.signIn(ADA)
    const old = newPasskey(ada, { transports: ['usb'] })
    world.store.passkeys.add(old)

    const started = await startAddPasskey(world.ports, new Date(), '1.2.3.4')

    expect(started).toMatchObject({ ok: true, options: { challenge: expect.any(String) } })
    const challenge = started.ok ? started.options.challenge : 'none'
    expect(world.ceremony.requests).toEqual([
      {
        relyingParty: TEST_RELYING_PARTY,
        userName: DEFAULT_PASSKEY_LABEL,
        userHandle: await world.store.passkeys.userHandleFor(ada),
        existing: [{ credentialId: old.credentialId, transports: ['usb'] }],
      },
    ])
    expect(await world.store.challenges.takeForThisBrowser({ purpose: 'add', now: NOW })).toEqual({
      challenge,
      account: ada,
    })
  })

  it('is refused with the one failure, and the ceremony not called, when the switch is off', async () => {
    await world.signIn(ADA)
    world.switchOff()
    const signInSession = vi.spyOn(world.store.sessions, 'signInSession')

    expect(await startAddPasskey(world.ports, new Date(), null)).toEqual({
      ok: false,
      failure: 'failed',
    })

    expect(signInSession).not.toHaveBeenCalled()
    expect(world.ceremony.requests).toEqual([])
  })

  it.each([
    ['nobody signed in', async () => {}],
    [
      'a session older than the window',
      async () => {
        await world.signIn(ADA)
        vi.setSystemTime(NOW.getTime() + RECENT_SIGN_IN_WINDOW_MS + 1)
      },
    ],
  ])('asks for a new sign-in for %s, making nothing', async (_name, arrange) => {
    await arrange()

    expect(await startAddPasskey(world.ports, new Date(), '1.2.3.4')).toEqual({
      ok: false,
      failure: 'sign-in-again',
    })

    expect(world.ceremony.requests).toEqual([])
    expect(await holdsChallenge()).toBe(false)
  })

  it('refuses an account that has the most passkeys', async () => {
    const ada = await world.signIn(ADA)
    for (let i = 0; i < MAX_PASSKEYS_PER_ACCOUNT; i++) world.store.passkeys.add(newPasskey(ada))

    expect(await startAddPasskey(world.ports, new Date(), '1.2.3.4')).toEqual({
      ok: false,
      failure: 'cap',
    })

    expect(await holdsChallenge()).toBe(false)
  })

  it('limits each connection, then answers too many', async () => {
    const answers = []
    for (let n = 0; n < 11; n++) {
      await world.signIn(neighbor(n))
      answers.push(await startAddPasskey(world.ports, new Date(), '9.9.9.9'))
    }
    expect(answers.slice(0, 10).every((a) => a.ok)).toBe(true)
    expect(answers[10]).toEqual({ ok: false, failure: 'too-many' })

    await world.signIn(neighbor(11))
    expect(await startAddPasskey(world.ports, new Date(), '8.8.8.8')).toMatchObject({ ok: true })
  })

  it('limits each account across connections, without blocking another account or any connection', async () => {
    await world.signIn(neighbor(12))
    const results = []
    for (let i = 0; i < 11; i++)
      results.push(await startAddPasskey(world.ports, new Date(), `10.0.0.${i}`))
    expect(results.slice(0, 10).every((a) => a.ok)).toBe(true)
    expect(results[10]).toEqual({ ok: false, failure: 'too-many' })

    // Another account, on the same fresh connection the first was refused on, is not blocked
    await world.signIn(neighbor(13))
    expect(await startAddPasskey(world.ports, new Date(), '10.0.0.10')).toMatchObject({ ok: true })
    expect(PASSKEY_OPTIONS_LIMITS).not.toHaveProperty('siteWide')
  })
})
