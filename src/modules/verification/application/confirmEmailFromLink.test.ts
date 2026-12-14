import { describe, expect, it, vi } from 'vitest'

import { SlidingWindowCounter } from '@/platform/lib'
import type { HumanVerifier } from '@/platform/lib/humanCheck'
import { recordingEmailSender } from '@/platform/lib/testing/recordingEmailSender'

import { CONFIRMATION_LIMITS } from '../domain/limits'
import type { ConfirmAttemptResult } from '../domain/types'
import { fakeConfirmation, inMemoryConfirmationStore } from '../testing/inMemoryConfirmationStore'
import {
  confirmEmailFromLink,
  type ConfirmAttempt,
  type ConfirmFromLinkDeps,
} from './confirmEmailFromLink'

const HOUR = 60 * 60 * 1000
const NOW = Date.parse('2026-10-22T12:00:00.000Z')
const iso = (ms: number) => new Date(ms).toISOString()
const SITE = 'https://sprechereast.com'
const ANA = 'ana@example.com'
const TOKEN = 'k'.repeat(43)

/** A robot check that is off: most tests are about the link, not the check. */
const checkOff: HumanVerifier = { isEnabled: () => false, verify: async () => ({ ok: true }) }

/** A robot check that is on and passes only the token "human". */
const checkOn = (): HumanVerifier => ({
  isEnabled: () => true,
  verify: vi.fn<HumanVerifier['verify']>(async (token) =>
    token === 'human' ? { ok: true } : { ok: false, reason: 'bad' },
  ),
})

/** A store with one address whose link (`TOKEN`) was sent `sentAgo` ms ago. */
function withLink(sentAgo = HOUR, confirmedAt: string | null = null) {
  const store = inMemoryConfirmationStore([
    {
      token: TOKEN,
      confirmation: fakeConfirmation({
        id: '1',
        email: ANA,
        confirmedAt,
        tokenExpiresAt: iso(NOW - sentAgo + 24 * HOUR),
      }),
    },
  ])
  vi.spyOn(store, 'findByLinkToken')
  vi.spyOn(store, 'confirmOnce')
  return store
}

/** Everything the binding hands the use case: a fresh tries counter, and the robot check off. */
function depsFor(more: Partial<ConfirmFromLinkDeps> = {}) {
  const emailSender = recordingEmailSender()
  const deps: ConfirmFromLinkDeps = {
    store: withLink(),
    listeners: [],
    emailSender,
    humanVerifier: checkOff,
    tries: new SlidingWindowCounter(CONFIRMATION_LIMITS.connectionWindowMs),
    siteUrl: SITE,
    report: vi.fn(),
    ...more,
  }
  return { deps, sent: emailSender.sent, emailSender }
}

/** The endpoint's reader of the body's token: a spy, so a test can see whether it was read. */
const reads = (token: unknown) => vi.fn(async () => token)

/** One Confirm click with this token, from one connection, with no robot-check token. */
const attempt = (token: unknown, clientIp: string | null = '203.0.113.7'): ConfirmAttempt => ({
  readToken: reads(token),
  clientIp,
  humanToken: null,
})

const click = (deps: ConfirmFromLinkDeps, token: unknown = TOKEN, at = NOW) =>
  confirmEmailFromLink(deps, attempt(token), at)

const outcomeOf = (result: ConfirmAttemptResult) =>
  'outcome' in result ? result.outcome : result.refused

describe('confirmEmailFromLink', () => {
  it('confirms the address, runs the listeners, then sends the welcome email once', async () => {
    const store = withLink()
    const listener = vi.fn(async () => {})
    const { deps, sent } = depsFor({ store, listeners: [listener] })

    expect(await click(deps)).toEqual({ outcome: 'confirmed', email: ANA })
    expect(await store.findByLinkToken(TOKEN)).toMatchObject({
      confirmedAt: iso(NOW),
      welcomeSentAt: iso(NOW),
    })
    expect(store.confirmOnce).toHaveBeenCalledWith('1', iso(NOW))
    expect(listener).toHaveBeenCalledExactlyOnceWith(ANA)
    expect(sent.map((email) => [email.to, email.subject])).toEqual([
      [ANA, 'Welcome to Sprecher East'],
    ])
    expect(sent[0]?.text).toContain(SITE)

    expect(await click(deps, TOKEN, NOW + HOUR)).toEqual({
      outcome: 'already-confirmed',
      email: ANA,
    })
    expect(listener).toHaveBeenCalledOnce()
    expect(sent).toHaveLength(1)
  })

  it('confirms and welcomes once when two clicks arrive at the same time', async () => {
    const store = withLink()
    const listener = vi.fn(async () => {})
    const { deps, sent } = depsFor({ store, listeners: [listener] })

    // Both clicks read the record before either writes, so only the store's one conditional
    // write can tell them apart
    const outcomes = (await Promise.all([click(deps), click(deps)])).map(outcomeOf)

    expect(outcomes.sort()).toEqual(['already-confirmed', 'confirmed'])
    expect(store.findByLinkToken).toHaveBeenCalledTimes(2)
    expect(listener).toHaveBeenCalledOnce()
    expect(sent).toHaveLength(1)
  })

  it('says a link expired 24 hours after it was sent, and changes nothing', async () => {
    const store = withLink(24 * HOUR)
    const { deps, sent } = depsFor({ store })
    expect(await click(deps)).toEqual({ outcome: 'expired' })
    expect(store.confirmOnce).not.toHaveBeenCalled()
    expect(await store.findByLinkToken(TOKEN)).toMatchObject({ confirmedAt: null })
    expect(sent).toEqual([])
  })

  it('confirms a link one moment before it expires', async () => {
    const { deps } = depsFor({ store: withLink(24 * HOUR - 1) })
    expect(await click(deps)).toMatchObject({ outcome: 'confirmed' })
  })

  it('says a link is not valid when its token is unknown or malformed, and changes nothing', async () => {
    const store = withLink()
    const { deps, sent } = depsFor({ store })
    expect(await click(deps, 'u'.repeat(43))).toEqual({ outcome: 'invalid' })
    expect(store.findByLinkToken).toHaveBeenCalledOnce()
    for (const token of ['not-a-token', undefined, null, 42]) {
      expect(await confirmEmailFromLink(deps, attempt(token), NOW)).toEqual({ outcome: 'invalid' })
    }
    // A malformed token never reaches the store
    expect(store.findByLinkToken).toHaveBeenCalledOnce()
    expect(store.confirmOnce).not.toHaveBeenCalled()
    expect(sent).toEqual([])
  })

  it('answers already-confirmed for a link confirmed before, and sends nothing', async () => {
    const store = withLink(HOUR, iso(NOW - HOUR))
    const listener = vi.fn(async () => {})
    const { deps, sent } = depsFor({ store, listeners: [listener] })
    expect(await click(deps)).toEqual({ outcome: 'already-confirmed', email: ANA })
    expect(store.confirmOnce).not.toHaveBeenCalled()
    expect(listener).not.toHaveBeenCalled()
    expect(sent).toEqual([])
  })

  it('still confirms and welcomes when a listener fails, and reports the failure', async () => {
    const failure = new Error('ana@example.com')
    const failing = vi.fn(async () => {
      throw failure
    })
    const after = vi.fn(async () => {})
    const { deps, sent } = depsFor({ listeners: [failing, after] })

    expect(await click(deps)).toMatchObject({ outcome: 'confirmed' })
    expect(after).toHaveBeenCalled()
    expect(sent).toHaveLength(1)
    expect(deps.report).toHaveBeenCalledExactlyOnceWith('A step after confirming an email', failure)
  })

  it('stays confirmed when the welcome email fails, reports it and never retries it', async () => {
    const store = withLink()
    const { deps, sent, emailSender } = depsFor({ store })
    const failure = new Error('SMTP down')
    emailSender.failNext(failure)

    expect(await click(deps)).toMatchObject({ outcome: 'confirmed' })
    expect(await store.findByLinkToken(TOKEN)).toMatchObject({ confirmedAt: iso(NOW) })
    expect(deps.report).toHaveBeenCalledExactlyOnceWith('Sending the welcome email', failure)

    expect(await click(deps)).toMatchObject({ outcome: 'already-confirmed' })
    expect(sent).toEqual([])
  })
})

describe('confirmEmailFromLink: the tries limit and the robot check, before the link (#303)', () => {
  it('allows 20 tries an hour from one connection, then refuses without reading the link', async () => {
    const store = withLink()
    const { deps } = depsFor({ store })
    for (let i = 0; i < 20; i++)
      await confirmEmailFromLink(deps, attempt(TOKEN, '198.51.100.1'), NOW)
    vi.mocked(store.findByLinkToken).mockClear()

    const refused = attempt(TOKEN, '198.51.100.1')
    expect(await confirmEmailFromLink(deps, refused, NOW)).toEqual({ refused: 'too-many-tries' })
    expect(refused.readToken).not.toHaveBeenCalled()
    expect(store.findByLinkToken).not.toHaveBeenCalled()
    // An hour later the connection may try again
    expect(
      await confirmEmailFromLink(deps, attempt(TOKEN, '198.51.100.1'), NOW + HOUR),
    ).toMatchObject({ outcome: 'already-confirmed' })
    // Another connection, and a request with no client IP, are not held back
    expect(await confirmEmailFromLink(deps, attempt(TOKEN, '198.51.100.2'), NOW)).toMatchObject({
      outcome: 'already-confirmed',
    })
    for (let i = 0; i < 21; i++) {
      expect(await confirmEmailFromLink(deps, attempt(TOKEN, null), NOW)).toMatchObject({
        outcome: 'already-confirmed',
      })
    }
  })

  it('confirms nothing, and reads neither the token nor a record, without a robot-check token that passes', async () => {
    const store = withLink()
    const { deps, sent } = depsFor({ store, humanVerifier: checkOn() })
    const readToken = reads(TOKEN)
    for (const humanToken of [null, 'bot']) {
      expect(
        await confirmEmailFromLink(deps, { readToken, clientIp: null, humanToken }, NOW),
      ).toEqual({ refused: 'robot-check', reason: 'bad' })
    }
    expect(readToken).not.toHaveBeenCalled()
    expect(store.findByLinkToken).not.toHaveBeenCalled()
    expect(store.confirmOnce).not.toHaveBeenCalled()
    expect(sent).toEqual([])
  })

  it('runs the robot check before the token is read, even for a malformed one', async () => {
    const { deps } = depsFor({ humanVerifier: checkOn() })
    const readToken = reads('not-a-token')
    expect(
      await confirmEmailFromLink(deps, { readToken, clientIp: null, humanToken: null }, NOW),
    ).toEqual({ refused: 'robot-check', reason: 'bad' })
    expect(readToken).not.toHaveBeenCalled()
  })

  it('counts a try before the robot check, and checks no token once over the limit', async () => {
    const humanVerifier = checkOn()
    const { deps } = depsFor({ humanVerifier })
    const tried = { readToken: reads(TOKEN), clientIp: '198.51.100.1', humanToken: 'bot' }
    for (let i = 0; i < 20; i++) await confirmEmailFromLink(deps, tried, NOW)
    expect(humanVerifier.verify).toHaveBeenCalledTimes(20)

    expect(await confirmEmailFromLink(deps, tried, NOW)).toEqual({ refused: 'too-many-tries' })
    expect(humanVerifier.verify).toHaveBeenCalledTimes(20)
    expect(tried.readToken).not.toHaveBeenCalled()
  })

  it('follows the link once the robot check passes', async () => {
    const { deps } = depsFor({ humanVerifier: checkOn() })
    const readToken = reads(TOKEN)
    expect(
      await confirmEmailFromLink(deps, { readToken, clientIp: null, humanToken: 'human' }, NOW),
    ).toEqual({ outcome: 'confirmed', email: ANA })
    expect(readToken).toHaveBeenCalledOnce()
  })
})
