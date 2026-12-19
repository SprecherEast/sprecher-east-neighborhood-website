import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { RegistrationAnswer } from '../domain/addPasskey'
import type { AccountId } from '../domain/ids'
import {
  CHALLENGE_TTL_MS,
  DEFAULT_PASSKEY_LABEL,
  MAX_PASSKEYS_PER_ACCOUNT,
} from '../domain/passkeys'
import { RECENT_SIGN_IN_WINDOW_MS } from '../domain/signInSession'
import { addPasskeyWorld, NOW, type AddPasskeyWorld } from '../testing/addPasskeyFakes'
import { ACCOUNTS, ADA, GRACE } from '../testing/contract/fixtures'
import { newChallenge, newPasskey, TEST_RELYING_PARTY } from '../testing/passkeyFixtures'
import { finishAddPasskey } from './addPasskey'

// The second step of adding a passkey on the fakes (#1891): the order of the checks, what each
// refusal answers, and that the passkey only ever lands on the session's own account. Ada is
// signed in in this browser; Grace is another account. The first step is
// `addPasskey.start.test.ts`.

let world: AddPasskeyWorld
let ada: AccountId
let grace: AccountId

const FAILED = { ok: false, failure: 'failed' }
const SIGN_IN_AGAIN = { ok: false, failure: 'sign-in-again' }

const finish = (answer: RegistrationAnswer, label?: string) =>
  finishAddPasskey(world.ports, () => new Date(), { answer, label }, world.background)

const labelsOf = async (account: AccountId) =>
  (await world.store.passkeys.listFor(account)).map(({ label }) => label)

/** Whether this browser still holds an adding challenge; uses it up. */
const holdsChallenge = async () =>
  (await world.store.challenges.takeForThisBrowser({ purpose: 'add', now: new Date() })) !== null

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  world = addPasskeyWorld(ACCOUNTS)
  world.store.useBrowser('another')
  grace = await world.signIn(GRACE)
  world.store.useBrowser('first')
  ada = await world.signIn(ADA)
})
afterEach(() => {
  vi.useRealTimers()
})

describe('finishAddPasskey', () => {
  it('saves a good answer for the session’s account only, then sends the note after the response', async () => {
    const answer = await world.answerFor(ada)

    expect(await finish(answer, 'My phone')).toEqual({ ok: true })

    expect(world.ceremony.checks).toEqual([
      { challenge: world.issued[0], relyingParty: TEST_RELYING_PARTY },
    ])
    expect(await world.store.passkeys.listFor(ada)).toMatchObject([
      { accountId: ada, credentialId: answer.id, label: 'My phone', counter: 0 },
    ])
    expect(await labelsOf(grace)).toEqual([])
    expect(world.emails.sent).toEqual([])
    expect(world.background.queued).toEqual(['Passkey added note'])
    await world.background.runAll()
    const [note, ...more] = world.emails.sent
    expect(more).toEqual([])
    expect(note?.to).toBe(ADA.email)
    expect(note?.text).toContain('“My phone”')
  })

  it('gives an unnamed passkey the default label, and cleans a typed one', async () => {
    await finish(await world.answerFor(ada), undefined)
    await finish(await world.answerFor(ada), '  Ada’s\n  laptop  ')

    expect(await labelsOf(ada)).toEqual([DEFAULT_PASSKEY_LABEL, 'Ada’s laptop'])
  })

  it('still adds when the note can’t be sent: the failure stays in the background task', async () => {
    world.emails.failNext(new Error('smtp ada@example.com down'))

    expect(await finish(await world.answerFor(ada))).toEqual({ ok: true })
    await world.background.runAll()

    expect(world.background.failed).toEqual(['Passkey added note'])
    expect(await labelsOf(ada)).toHaveLength(1)
  })

  it('is refused with the one failure when the switch is off, taking nothing', async () => {
    const answer = await world.answerFor(ada)
    world.switchOff()

    expect(await finish(answer)).toEqual(FAILED)

    expect(world.ceremony.checks).toEqual([])
    expect(await holdsChallenge()).toBe(true)
  })

  it('refuses a browser with no challenge, or one already taken, and checks nothing', async () => {
    const answer = await world.answerFor(ada)
    await world.store.challenges.takeForThisBrowser({ purpose: 'add', now: NOW })

    expect(await finish(answer)).toEqual(FAILED)

    expect(world.ceremony.checks).toEqual([])
    expect(await labelsOf(ada)).toEqual([])
  })

  it('refuses a challenge that has outlived its time, and checks nothing', async () => {
    vi.setSystemTime(NOW.getTime() - CHALLENGE_TTL_MS)
    const answer = await world.answerFor(ada)
    // A fresh sign-in, so only the challenge is too old
    vi.setSystemTime(NOW)
    await world.signIn(ADA)

    expect(await finish(answer)).toEqual(FAILED)

    expect(world.ceremony.checks).toEqual([])
    expect(await labelsOf(ada)).toEqual([])
  })

  it('refuses a challenge made for another account', async () => {
    expect(await finish(await world.answerFor(grace))).toEqual(FAILED)

    expect(world.ceremony.checks).toEqual([])
    expect(await labelsOf(ada)).toEqual([])
    expect(await labelsOf(grace)).toEqual([])
  })

  it('refuses a challenge that belongs to no account', async () => {
    const challenge = newChallenge()
    await world.store.challenges.issue({ purpose: 'add', challenge, account: null, now: NOW })

    expect(await finish(world.ceremony.answerTo(challenge, TEST_RELYING_PARTY))).toEqual(FAILED)

    expect(world.ceremony.checks).toEqual([])
    expect(await labelsOf(ada)).toEqual([])
  })

  it('asks for a new sign-in when the session has aged past the window by the time of the answer, using the challenge up', async () => {
    const answer = await world.answerFor(ada)
    vi.setSystemTime(NOW.getTime() + RECENT_SIGN_IN_WINDOW_MS + 1)

    expect(await finish(answer)).toEqual(SIGN_IN_AGAIN)

    expect(world.ceremony.checks).toEqual([])
    expect(await holdsChallenge()).toBe(false)
    expect(await labelsOf(ada)).toEqual([])
  })

  it('asks for a new sign-in when there is no session, still using up the browser’s challenge', async () => {
    const answer = await world.answerFor(ada)
    await world.store.sessions.end()

    expect(await finish(answer)).toEqual(SIGN_IN_AGAIN)

    expect(await holdsChallenge()).toBe(false)
    expect(await labelsOf(ada)).toEqual([])
  })

  it('stops at the window’s end during the add: a session that is recent at first and old when saving is refused', async () => {
    const answer = await world.answerFor(ada)
    vi.setSystemTime(NOW.getTime() + RECENT_SIGN_IN_WINDOW_MS - 1000)
    const verify = world.ceremony.verifyNewPasskey
    vi.spyOn(world.ceremony, 'verifyNewPasskey').mockImplementation(async (check) => {
      vi.setSystemTime(NOW.getTime() + RECENT_SIGN_IN_WINDOW_MS + 4000)
      return verify(check)
    })

    expect(await finish(answer)).toEqual(SIGN_IN_AGAIN)

    expect(await labelsOf(ada)).toEqual([])
  })

  it('refuses at the cap, and counts again right before saving', async () => {
    for (let i = 1; i < MAX_PASSKEYS_PER_ACCOUNT; i++) world.store.passkeys.add(newPasskey(ada))
    const last = world.store.passkeys.add(newPasskey(ada))
    expect(await finish(await world.answerFor(ada))).toEqual({ ok: false, failure: 'cap' })
    expect(world.ceremony.checks).toEqual([])

    // Under the cap at first; another add lands while this answer is being checked
    await world.store.passkeys.removeOwn(ada, last)
    const answer = await world.answerFor(ada)
    const verify = world.ceremony.verifyNewPasskey
    vi.spyOn(world.ceremony, 'verifyNewPasskey').mockImplementation(async (check) => {
      world.store.passkeys.add(newPasskey(ada, { label: 'Added meanwhile' }))
      return verify(check)
    })
    const count = vi.spyOn(world.store.passkeys, 'countFor')

    expect(await finish(answer)).toEqual({ ok: false, failure: 'cap' })

    expect(count).toHaveBeenCalledTimes(2)
    expect(await world.store.passkeys.countFor(ada)).toBe(MAX_PASSKEYS_PER_ACCOUNT)
    expect(await labelsOf(ada)).toContain('Added meanwhile')
  })

  it('refuses an answer the ceremony doesn’t verify, saving nothing', async () => {
    await world.answerFor(ada)
    const forAnother = world.ceremony.answerTo(newChallenge(), TEST_RELYING_PARTY)

    expect(await finish(forAnother)).toEqual(FAILED)

    expect(await labelsOf(ada)).toEqual([])
    expect(world.background.queued).toEqual([])
  })

  it('refuses a credential that is stored already, leaving it on its account and sending nothing', async () => {
    const graces = newPasskey(grace, { label: 'Grace’s key' })
    world.store.passkeys.add(graces)

    expect(await finish(await world.answerFor(ada, graces.credentialId))).toEqual(FAILED)

    expect(await labelsOf(ada)).toEqual([])
    expect(await world.store.passkeys.listFor(grace)).toMatchObject([
      { label: 'Grace’s key', publicKey: graces.publicKey },
    ])
    expect(world.background.queued).toEqual([])
  })

  it('gives the one failure when anything throws, logging only the error’s class', async () => {
    vi.spyOn(world.store.passkeys, 'save').mockRejectedValue(
      new RangeError('Failed query: insert … ada@example.com'),
    )

    expect(await finish(await world.answerFor(ada))).toEqual(FAILED)

    expect(console.error).toHaveBeenCalledWith('Passkey add failed on the server (RangeError)')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('ada@')
  })
})
