import { describe, expect, it, vi } from 'vitest'

import { SlidingWindowCounter } from '@/platform/lib'
import { recordingEmailSender } from '@/platform/lib/testing/recordingEmailSender'

import { CONFIRMATION_LIMITS } from '../domain/limits'
import { fakeConfirmation, inMemoryConfirmationStore } from '../testing/inMemoryConfirmationStore'
import { requestConfirmation, type RequestConfirmationDeps } from './requestConfirmation'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
const NOW = Date.parse('2026-10-22T12:00:00.000Z')
const iso = (ms: number) => new Date(ms).toISOString()
const SITE = 'https://sprechereast.com'
const ANA = 'ana@example.com'
const HERE = { clientIp: '203.0.113.7' }
const ELSEWHERE = { clientIp: '198.51.100.4' }
const NO_IP = { clientIp: null }

/** Everything the binding hands the use case, with fresh counters, as one process starts with. */
function depsFor(more: Partial<RequestConfirmationDeps> = {}) {
  const emailSender = recordingEmailSender()
  const store = inMemoryConfirmationStore()
  const deps: RequestConfirmationDeps = {
    store,
    emailSender,
    connections: new SlidingWindowCounter(CONFIRMATION_LIMITS.connectionWindowMs),
    siteWide: new SlidingWindowCounter(CONFIRMATION_LIMITS.siteWideWindowMs),
    siteUrl: SITE,
    ...more,
  }
  return { deps, store, emailSender, sent: emailSender.sent }
}

/** The token in a confirmation email's link. */
const tokenIn = (text: string | undefined) => /token=([\w-]{43})/.exec(text ?? '')?.[1] ?? ''

describe('requestConfirmation', () => {
  it('keeps a new link for the address, then emails it there', async () => {
    const { deps, store, sent } = depsFor()
    vi.spyOn(store, 'startWithLink')

    expect(await requestConfirmation(deps, ' Ana@Example.com ', HERE, NOW)).toBe('sent')

    expect(store.startWithLink).toHaveBeenCalledExactlyOnceWith(ANA, {
      sendCount: 1,
      sendWindowStart: iso(NOW),
      expiresAt: iso(NOW + DAY),
      sentAt: iso(NOW),
    })
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ to: ANA, subject: 'Confirm your email for Sprecher East' })
    const token = tokenIn(sent[0]?.text)
    expect(sent[0]?.text).toContain(`${SITE}/confirm-email?token=${token}`)
    expect(sent[0]?.html).toContain(`${SITE}/confirm-email?token=${token}`)
    expect(await store.findByLinkToken(token)).toMatchObject({
      email: ANA,
      tokenExpiresAt: iso(NOW + DAY),
      sendCount: 1,
    })
  })

  it('keeps the link before the email goes, and throws when the email fails', async () => {
    const { deps, store, emailSender } = depsFor()
    emailSender.failNext(new Error('SMTP down'))

    await expect(requestConfirmation(deps, ANA, HERE, NOW)).rejects.toThrow('SMTP down')

    expect(await store.findByAddress(ANA)).toMatchObject({ sendCount: 1 })
  })

  it('sends nothing to an address that is already confirmed', async () => {
    const confirmed = fakeConfirmation({ id: '1', email: ANA, confirmedAt: iso(NOW - DAY) })
    const store = inMemoryConfirmationStore([{ token: 'a'.repeat(43), confirmation: confirmed }])
    vi.spyOn(store, 'replaceLink')
    const { deps, sent } = depsFor({ store })

    expect(await requestConfirmation(deps, ANA, HERE, NOW)).toBe('already-confirmed')
    expect(sent).toEqual([])
    expect(store.replaceLink).not.toHaveBeenCalled()
  })

  it('reads and sends nothing for something that is not one address', async () => {
    const { deps, store, sent } = depsFor()
    vi.spyOn(store, 'findByAddress')

    for (const value of ['a@example.com, b@example.com', '', 42, null]) {
      expect(await requestConfirmation(deps, value, HERE, NOW)).toBe('invalid-address')
    }
    expect(sent).toEqual([])
    expect(store.findByAddress).not.toHaveBeenCalled()
  })

  it('replaces the link on a repeat request, so only the newest one works', async () => {
    const { deps, store, sent } = depsFor()
    await requestConfirmation(deps, ANA, HERE, NOW)
    await requestConfirmation(deps, ANA, HERE, NOW + 1000)

    const [first, latest] = sent.map((email) => tokenIn(email.text))
    expect(await store.findByLinkToken(first ?? '')).toBeNull()
    expect(await store.findByLinkToken(latest ?? '')).toMatchObject({
      email: ANA,
      sendCount: 2,
      sendWindowStart: iso(NOW),
      tokenExpiresAt: iso(NOW + 1000 + DAY),
    })
  })

  it('sends at most 3 links a day to one address, from any connection, keeping nothing over it', async () => {
    const { deps, store, sent } = depsFor()
    for (let i = 0; i < 3; i++) await requestConfirmation(deps, ANA, i % 2 ? HERE : ELSEWHERE, NOW)
    const third = await store.findByAddress(ANA)

    expect(await requestConfirmation(deps, ANA, ELSEWHERE, NOW)).toBe('address-limit')
    expect(sent).toHaveLength(3)
    expect(await store.findByAddress(ANA)).toEqual(third)

    expect(await requestConfirmation(deps, ANA, HERE, NOW + DAY)).toBe('sent')
  })

  it('sends at most 5 links an hour from one connection, keyed on the client IP it is given', async () => {
    const { deps, store, sent } = depsFor()
    for (let i = 0; i < 5; i++) await requestConfirmation(deps, `person${i}@example.com`, HERE, NOW)

    expect(await requestConfirmation(deps, 'person5@example.com', HERE, NOW)).toBe(
      'connection-limit',
    )
    expect(sent).toHaveLength(5)
    expect(await store.findByAddress('person5@example.com')).toBeNull()
    // Another connection still gets its links
    expect(await requestConfirmation(deps, 'person6@example.com', ELSEWHERE, NOW)).toBe('sent')

    expect(await requestConfirmation(deps, 'person7@example.com', HERE, NOW + HOUR - 1)).toBe(
      'connection-limit',
    )
    expect(await requestConfirmation(deps, 'person8@example.com', HERE, NOW + HOUR)).toBe('sent')
  })

  it('applies only the site-wide limit without a client IP', async () => {
    const { deps, sent } = depsFor()
    for (let i = 0; i < 10; i++) {
      expect(await requestConfirmation(deps, `person${i}@example.com`, NO_IP, NOW)).toBe('sent')
    }
    expect(sent).toHaveLength(10)
  })

  it('sends at most 30 links an hour site-wide, even without a client IP', async () => {
    const { deps, store, sent } = depsFor()
    for (let i = 0; i < 30; i++)
      await requestConfirmation(deps, `person${i}@example.com`, NO_IP, NOW)

    expect(await requestConfirmation(deps, 'person30@example.com', NO_IP, NOW)).toBe('site-limit')
    expect(sent).toHaveLength(30)
    expect(await store.findByAddress('person30@example.com')).toBeNull()

    expect(await requestConfirmation(deps, 'person31@example.com', NO_IP, NOW + HOUR - 1)).toBe(
      'site-limit',
    )
    expect(await requestConfirmation(deps, 'person32@example.com', NO_IP, NOW + HOUR)).toBe('sent')
  })

  it('checks the address, then the connection, then the site, taking nothing from a later counter', async () => {
    const connections = { tryTake: vi.fn(() => false) }
    const siteWide = { tryTake: vi.fn(() => true) }
    const full = fakeConfirmation({
      id: '1',
      email: ANA,
      sendCount: CONFIRMATION_LIMITS.perAddress,
      sendWindowStart: iso(NOW - HOUR),
    })
    const store = inMemoryConfirmationStore([{ token: 'a'.repeat(43), confirmation: full }])
    const { deps } = depsFor({ store, connections, siteWide })

    expect(await requestConfirmation(deps, ANA, HERE, NOW)).toBe('address-limit')
    expect(connections.tryTake).not.toHaveBeenCalled()

    expect(await requestConfirmation(deps, 'ben@example.com', HERE, NOW)).toBe('connection-limit')
    expect(connections.tryTake).toHaveBeenCalledExactlyOnceWith(
      HERE.clientIp,
      CONFIRMATION_LIMITS.perConnection,
      NOW,
    )
    expect(siteWide.tryTake).not.toHaveBeenCalled()
  })
})
