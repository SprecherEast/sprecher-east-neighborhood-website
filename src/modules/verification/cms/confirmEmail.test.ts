import type { PayloadRequest } from 'payload'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SlidingWindowCounter } from '@/platform/lib'
import type { HumanVerifier } from '@/platform/lib/humanCheck'
import type { EmailConfirmedListener } from '@/platform/payload/emailConfirmer'

import { CONFIRMATION_LIMITS } from '../domain/limits'
import { newConfirmationToken } from './token'
import { fakeRequest } from '../testing/fakeRequest'
import { confirmEmail, type ConfirmFlowParts } from './confirmEmail'

const HOUR = 60 * 60 * 1000
const NOW = Date.parse('2026-10-22T12:00:00.000Z')
const iso = (ms: number) => new Date(ms).toISOString()

/** A robot check that is off: most tests are about the link, not the check. */
const checkOff: HumanVerifier = { isEnabled: () => false, verify: async () => ({ ok: true }) }

/** A robot check that is on and passes only the token "human". */
const checkOn = (): HumanVerifier => ({
  isEnabled: () => true,
  verify: vi.fn<HumanVerifier['verify']>(async (token) =>
    token === 'human' ? { ok: true } : { ok: false, reason: 'bad' },
  ),
})

/** What `cms.ts` hands the flow: a fresh tries counter per test, and the robot check off. */
const parts = (more: Partial<ConfirmFlowParts> = {}): ConfirmFlowParts => ({
  listeners: [],
  attempts: new SlidingWindowCounter(CONFIRMATION_LIMITS.connectionWindowMs),
  verifier: checkOff,
  ...more,
})

/** The endpoint's reader of the body's token: a spy, so a test can see whether it was read. */
const reads = (token: unknown) => vi.fn(async () => token)

/** One Confirm click with this token, from one connection, with the robot check off. */
const click = (
  token: unknown,
  req: PayloadRequest,
  listeners: readonly EmailConfirmedListener[] = [],
  shared = parts({ listeners }),
) =>
  confirmEmail({ readToken: reads(token), clientIp: '203.0.113.7', humanToken: null }, req, shared)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://sprechereast.com')
})

afterEach(() => {
  vi.useRealTimers()
})

/** A request with one address whose link was sent `sentAgo` ms ago; returns the link's token. */
function withLink(sentAgo = HOUR, confirmedAt: string | null = null) {
  const fake = fakeRequest()
  const { token, tokenHash } = newConfirmationToken()
  fake.docs.push({
    id: 1,
    email: 'ana@example.com',
    confirmedAt,
    tokenHash,
    tokenExpiresAt: iso(NOW - sentAgo + 24 * HOUR),
    lastSentAt: iso(NOW - sentAgo),
  })
  return { ...fake, token }
}

describe('confirmEmail', () => {
  it('confirms the address, runs the listeners, then sends the welcome email once', async () => {
    const { docs, sent, req, token } = withLink()
    const listener = vi.fn(async () => {})

    expect(await click(token, req, [listener])).toEqual({
      outcome: 'confirmed',
      email: 'ana@example.com',
    })
    expect(docs[0]).toMatchObject({ confirmedAt: iso(NOW), welcomeSentAt: iso(NOW) })
    expect(listener).toHaveBeenCalledWith('ana@example.com', req)
    expect(sent.map((email) => [email.to, email.subject])).toEqual([
      ['ana@example.com', 'Welcome to Sprecher East'],
    ])

    expect(await click(token, req, [listener])).toEqual({
      outcome: 'already-confirmed',
      email: 'ana@example.com',
    })
    expect(listener).toHaveBeenCalledOnce()
    expect(sent).toHaveLength(1)
  })

  it('confirms once when two clicks arrive at the same time', async () => {
    const { docs, payload, sent, req, token } = withLink()
    const listener = vi.fn(async () => {})

    // Both clicks read the record before either writes, so only the write's own condition
    // (confirmedAt still empty) can tell them apart
    const outcomes = (
      await Promise.all([click(token, req, [listener]), click(token, req, [listener])])
    ).map((result) => ('outcome' in result ? result.outcome : result.refused))

    expect(outcomes.sort()).toEqual(['already-confirmed', 'confirmed'])
    expect(listener).toHaveBeenCalledOnce()
    expect(sent).toHaveLength(1)
    expect(payload.db.updateOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { and: [{ id: { equals: 1 } }, { confirmedAt: { exists: false } }] },
        data: { confirmedAt: iso(NOW), welcomeSentAt: iso(NOW), updatedAt: iso(NOW) },
      }),
    )
    expect(docs[0]?.confirmedAt).toBe(iso(NOW))
  })

  it('says a link expired 24 hours after it was sent, and changes nothing', async () => {
    const { docs, sent, req, token } = withLink(24 * HOUR)
    expect(await click(token, req)).toEqual({ outcome: 'expired' })
    expect(docs[0]?.confirmedAt).toBeNull()
    expect(sent).toEqual([])
  })

  it('says a link is not valid when its token is unknown or malformed', async () => {
    const { req } = withLink()
    expect(await click(newConfirmationToken().token, req)).toEqual({
      outcome: 'invalid',
    })
    expect(await click('not-a-token', req)).toEqual({ outcome: 'invalid' })
    expect(await click(undefined, req)).toEqual({ outcome: 'invalid' })
  })

  it('still confirms and welcomes when a listener fails, logging no address', async () => {
    const { payload, sent, req, token } = withLink()
    const failing = vi.fn(async () => {
      throw new Error('ana@example.com')
    })
    const after = vi.fn(async () => {})

    expect(await click(token, req, [failing, after])).toMatchObject({ outcome: 'confirmed' })
    expect(after).toHaveBeenCalled()
    expect(sent).toHaveLength(1)
    expect(payload.logger.error).toHaveBeenCalledWith(
      'A step after confirming an email failed (Error)',
    )
  })

  it('stays confirmed when the welcome email fails', async () => {
    const { docs, payload, req, token } = withLink()
    payload.sendEmail.mockRejectedValueOnce(new Error('SMTP down'))
    expect(await click(token, req)).toMatchObject({ outcome: 'confirmed' })
    expect(docs[0]?.confirmedAt).toBe(iso(NOW))
    expect(payload.logger.error).toHaveBeenCalledWith('Sending the welcome email failed (Error)')
  })
})

describe('confirmEmail: the tries limit and the robot check, before the link (#303)', () => {
  it('allows 20 tries an hour from one connection, then refuses without reading the link', async () => {
    const { payload, req, token } = withLink()
    const shared = parts()
    const from = (clientIp: string | null, readToken = reads(token)) => ({
      readToken,
      clientIp,
      humanToken: null,
    })
    for (let i = 0; i < 20; i++) await confirmEmail(from('198.51.100.1'), req, shared)
    payload.find.mockClear()

    const readToken = reads(token)
    expect(await confirmEmail(from('198.51.100.1', readToken), req, shared)).toEqual({
      refused: 'too-many-tries',
    })
    expect(readToken).not.toHaveBeenCalled()
    expect(payload.find).not.toHaveBeenCalled()
    // Another connection, and a request with no client IP, are not held back
    expect(await confirmEmail(from('198.51.100.2'), req, shared)).toMatchObject({
      outcome: 'already-confirmed',
    })
    for (let i = 0; i < 21; i++) {
      expect(await confirmEmail(from(null), req, shared)).toMatchObject({
        outcome: 'already-confirmed',
      })
    }
  })

  it('confirms nothing, and reads neither the token nor a record, without a robot-check token that passes', async () => {
    const { docs, payload, sent, req, token } = withLink()
    const readToken = reads(token)
    for (const humanToken of [null, 'bot']) {
      expect(
        await confirmEmail(
          { readToken, clientIp: null, humanToken },
          req,
          parts({ verifier: checkOn() }),
        ),
      ).toEqual({ refused: 'robot-check', reason: 'bad' })
    }
    expect(readToken).not.toHaveBeenCalled()
    expect(payload.find).not.toHaveBeenCalled()
    expect(docs[0]?.confirmedAt).toBeNull()
    expect(sent).toEqual([])
  })

  it('runs the robot check before the token is read, even for a malformed one', async () => {
    const { req } = withLink()
    const shared = parts({ verifier: checkOn() })
    const readToken = reads('not-a-token')
    expect(
      await confirmEmail({ readToken, clientIp: null, humanToken: null }, req, shared),
    ).toEqual({ refused: 'robot-check', reason: 'bad' })
    expect(readToken).not.toHaveBeenCalled()
  })

  it('counts a try before the robot check, and checks no token once over the limit', async () => {
    const { req, token } = withLink()
    const verifier = checkOn()
    const shared = parts({ verifier })
    const attempt = { readToken: reads(token), clientIp: '198.51.100.1', humanToken: 'bot' }
    for (let i = 0; i < 20; i++) await confirmEmail(attempt, req, shared)
    expect(verifier.verify).toHaveBeenCalledTimes(20)

    expect(await confirmEmail(attempt, req, shared)).toEqual({ refused: 'too-many-tries' })
    expect(verifier.verify).toHaveBeenCalledTimes(20)
    expect(attempt.readToken).not.toHaveBeenCalled()
  })

  it('follows the link once the robot check passes', async () => {
    const { req, token } = withLink()
    const shared = parts({ verifier: checkOn() })
    const readToken = reads(token)
    expect(
      await confirmEmail({ readToken, clientIp: null, humanToken: 'human' }, req, shared),
    ).toEqual({ outcome: 'confirmed', email: 'ana@example.com' })
    expect(readToken).toHaveBeenCalledOnce()
  })
})
