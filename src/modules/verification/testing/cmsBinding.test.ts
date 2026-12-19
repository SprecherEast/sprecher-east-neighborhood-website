import type { Endpoint, PayloadRequest, TaskHandler } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { payloadEmailSender } from '@/platform/email/payloadEmailSender'
import type { HumanVerifier } from '@/platform/lib/humanCheck'

import { createEmailVerification } from '../cms'
import { newLinkToken } from '../data/linkToken'
import { confirmPost as post, fakeRequest } from './fakeRequest'

/*
 * The composition root (#1889, #1892, #1894, #1897): the endpoint, the confirmer and the retention
 * task, as `cms.ts` binds them to the use cases on this area's adapter, on a fake Payload request.
 * Their own tests prove how each maps what the flows answer; these prove the binding hands the
 * flows the right parts. They sit here because a `cms/` file may not import the entry file.
 */

/** A robot check that is off: most tests are about the link, not the check. */
const checkOff: HumanVerifier = { isEnabled: () => false, verify: async () => ({ ok: true }) }

/** A robot check that is on and passes only the token "human". */
const checkOn: HumanVerifier = {
  isEnabled: () => true,
  verify: async (token) => (token === 'human' ? { ok: true } : { ok: false, reason: 'bad' }),
}

/** A keeper that still needs these addresses. */
const keeping = (...emails: string[]) => vi.fn(async () => new Set(emails))

/**
 * Email verification put together, with no listener or keeper unless a test gives one, and emails
 * sent through Payload's transport, as `payload.config.ts` binds it (the fake records them).
 */
const verification = (more: Partial<Parameters<typeof createEmailVerification>[0]> = {}) =>
  createEmailVerification({
    onConfirmedFor: () => [],
    keepersFor: () => [],
    emailSenderFor: payloadEmailSender,
    humanVerifier: checkOff,
    ...more,
  })

/** The collection's confirm endpoint, with a tries counter of its own. */
function confirmEndpoint(more: Parameters<typeof verification>[0] = {}): Endpoint {
  const { collection } = verification(more)
  const endpoint = collection.endpoints ? collection.endpoints[0] : undefined
  if (!endpoint) throw new Error('no confirm endpoint')
  return endpoint
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://sprechereast.com')
})

describe('the confirm endpoint, as cms.ts binds it', () => {
  it('answers "invalid" for a missing, unknown or unreadable token', async () => {
    const endpoint = confirmEndpoint()
    for (const body of [{ token: 'x' }, {}, null, 'not json']) {
      const response = await endpoint.handler(post(body))
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ outcome: 'invalid' })
    }
  })

  it('allows 20 tries an hour from one connection, then answers 429 without reading the body', async () => {
    const endpoint = confirmEndpoint()
    for (let i = 0; i < 20; i++) await endpoint.handler(post({ token: 'x' }))
    const refused = post({ token: 'x' })
    expect((await endpoint.handler(refused)).status).toBe(429)
    expect(refused.json).not.toHaveBeenCalled()
  })

  it('confirms nothing without a robot-check token that passes, and reads neither the body nor a record (#303)', async () => {
    const endpoint = confirmEndpoint({ humanVerifier: checkOn })
    const fake = fakeRequest()
    for (const robotToken of [undefined, 'bot']) {
      const req = post({ token: 'a'.repeat(43) }, fake, robotToken)
      const response = await endpoint.handler(req)
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({ error: 'robot-check' })
      expect(req.json).not.toHaveBeenCalled()
    }
    expect(fake.payload.find).not.toHaveBeenCalled()
  })

  it('follows the link once the robot check passes', async () => {
    const response = await confirmEndpoint({ humanVerifier: checkOn }).handler(
      post({ token: 'x' }, fakeRequest(), 'human'),
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ outcome: 'invalid' })
  })

  it('answers 500 with a fixed message when the database fails', async () => {
    const fake = fakeRequest()
    fake.payload.find.mockRejectedValueOnce(new Error('SQLITE_BUSY'))
    const response = await confirmEndpoint().handler(post({ token: 'a'.repeat(43) }, fake))
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: 'Something went wrong.' })
  })
})

describe('the confirmer, as cms.ts binds it', () => {
  it('is confirmed only for an address whose link was clicked, in any letter case', async () => {
    const { docs, req } = fakeRequest()
    docs.push(
      { id: 1, email: 'ana@example.com', confirmedAt: '2026-10-21T00:00:00.000Z' },
      { id: 2, email: 'ben@example.com', confirmedAt: null },
    )
    const confirmer = verification().emailConfirmerFor(req)
    expect(await confirmer.isConfirmed('Ana@Example.com')).toBe(true)
    expect(await confirmer.isConfirmed('ben@example.com')).toBe(false)
    expect(await confirmer.isConfirmed('cy@example.com')).toBe(false)
    expect(await confirmer.isConfirmed('not an address')).toBe(false)
  })

  it('counts as unconfirmed when the database fails, logging no address', async () => {
    const { payload, req } = fakeRequest()
    payload.find.mockRejectedValueOnce(new TypeError('SELECT … ana@example.com'))
    expect(await verification().emailConfirmerFor(req).isConfirmed('ana@example.com')).toBe(false)
    expect(payload.logger.error).toHaveBeenCalledWith(
      'Checking an email confirmation failed (TypeError)',
    )
  })

  it('sends a link and logs nothing', async () => {
    const { payload, sent, req } = fakeRequest()
    await verification().emailConfirmerFor(req).request('ana@example.com')
    expect(sent).toHaveLength(1)
    expect(payload.logger.warn).not.toHaveBeenCalled()
  })

  it('keeps a new link before emailing it through the sender, in the asking request', async () => {
    const { docs, payload, sent, req } = fakeRequest()
    await verification().emailConfirmerFor(req).request('Ana@Example.com')

    expect(docs).toEqual([
      expect.objectContaining({
        email: 'ana@example.com',
        sendCount: 1,
        tokenHash: expect.any(String),
      }),
    ])
    expect(sent.map((email) => [email.to, email.subject])).toEqual([
      ['ana@example.com', 'Confirm your email for Sprecher East'],
    ])
    expect(sent[0]?.text).toContain('https://sprechereast.com/confirm-email?token=')
    expect(payload.create.mock.invocationCallOrder[0]).toBeLessThan(
      payload.sendEmail.mock.invocationCallOrder[0] ?? 0,
    )
  })

  it('limits links per connection by the client IP of the request that asked', async () => {
    const { emailConfirmerFor } = verification()
    const here = fakeRequest()
    for (let i = 0; i < 5; i++) await emailConfirmerFor(here.req).request(`person${i}@example.com`)
    await emailConfirmerFor(here.req).request('person5@example.com')

    expect(here.sent).toHaveLength(5)
    expect(here.payload.logger.warn).toHaveBeenCalledExactlyOnceWith(
      'No confirmation email sent: connection-limit',
    )

    const elsewhere = fakeRequest({ ip: '198.51.100.4' })
    await emailConfirmerFor(elsewhere.req).request('person6@example.com')
    expect(elsewhere.sent).toHaveLength(1)
  })

  it('logs why nothing was sent, without the address', async () => {
    const { payload, req } = fakeRequest()
    await verification().emailConfirmerFor(req).request('not an address')
    expect(payload.logger.warn).toHaveBeenCalledWith('No confirmation email sent: invalid-address')
  })

  it('never throws when the email fails, so the message that asked is kept', async () => {
    const { payload, req } = fakeRequest()
    payload.sendEmail.mockRejectedValueOnce(new Error('SMTP down for ana@example.com'))
    await expect(
      verification().emailConfirmerFor(req).request('ana@example.com'),
    ).resolves.toBeUndefined()
    expect(payload.logger.error).toHaveBeenCalledWith(
      'Requesting an email confirmation failed (Error)',
    )
  })

  it('never passes the caller’s transaction to its own reads and writes', async () => {
    const { payload, req } = fakeRequest()
    req.transactionID = 'caller-tx'
    const confirmer = verification().emailConfirmerFor(req)

    await confirmer.isConfirmed('ana@example.com')
    await confirmer.request('ana@example.com')

    const calls = [payload.find, payload.create, payload.delete].flatMap((fn) => fn.mock.calls)
    expect(calls.length).toBeGreaterThan(0)
    for (const [args] of calls) {
      expect((args as { req: { transactionID?: unknown } }).req.transactionID).toBeUndefined()
    }
    expect(req.transactionID).toBe('caller-tx')
  })
})

/** A request holding one unconfirmed address whose link works for another minute. */
function withLink() {
  const fake = fakeRequest()
  const { token, tokenHash } = newLinkToken()
  fake.docs.push({
    id: 1,
    email: 'ana@example.com',
    confirmedAt: null,
    tokenHash,
    tokenExpiresAt: new Date(Date.now() + 60_000).toISOString(),
  })
  return { ...fake, token }
}

describe('following a link, as cms.ts binds it', () => {
  it('runs each listener once with the confirmed address, in the confirming request', async () => {
    const listener = vi.fn(async (_address: string) => {})
    const onConfirmedFor = vi.fn((_req: PayloadRequest) => [listener])
    const fake = withLink()

    const req = post({ token: fake.token }, fake)
    const response = await confirmEndpoint({ onConfirmedFor }).handler(req)

    expect(await response.json()).toEqual({ outcome: 'confirmed', email: 'ana@example.com' })
    // Bound to the confirming request, so its writes stay in that request's transaction (#1903)
    expect(onConfirmedFor).toHaveBeenCalledExactlyOnceWith(req)
    expect(listener).toHaveBeenCalledExactlyOnceWith('ana@example.com')
    expect(fake.sent.map((email) => [email.to, email.subject])).toEqual([
      ['ana@example.com', 'Welcome to Sprecher East'],
    ])
    expect(fake.sent[0]?.text).toContain('https://sprechereast.com')
  })

  it('confirms in one conditional write in the confirming request, claiming the welcome', async () => {
    const fake = withLink()
    const req = post({ token: fake.token }, fake)
    await confirmEndpoint().handler(req)

    expect(fake.payload.db.updateOne).toHaveBeenCalledExactlyOnceWith({
      collection: 'email-confirmations',
      where: { and: [{ id: { equals: 1 } }, { confirmedAt: { exists: false } }] },
      data: expect.objectContaining({ confirmedAt: expect.any(String) }),
      req,
    })
    const [{ data }] = fake.payload.db.updateOne.mock.calls[0] ?? [{ data: {} }]
    expect(data?.welcomeSentAt).toBe(data?.confirmedAt)
    expect(data?.updatedAt).toBe(data?.confirmedAt)
    expect(fake.payload.find).toHaveBeenCalledWith(expect.objectContaining({ req }))
  })

  it('logs a failing listener and a failing welcome by kind only, and still confirms', async () => {
    const fake = withLink()
    fake.payload.sendEmail.mockRejectedValueOnce(new Error('SMTP down for ana@example.com'))
    const failing = vi.fn(async () => {
      throw new TypeError('ana@example.com')
    })

    const response = await confirmEndpoint({ onConfirmedFor: () => [failing] }).handler(
      post({ token: fake.token }, fake),
    )

    expect(await response.json()).toEqual({ outcome: 'confirmed', email: 'ana@example.com' })
    expect(fake.payload.logger.error.mock.calls).toEqual([
      ['A step after confirming an email failed (TypeError)'],
      ['Sending the welcome email failed (Error)'],
    ])
  })
})

describe('the retention task, as cms.ts binds it', () => {
  it('deletes what the rules and keepers no longer keep, and logs counts only', async () => {
    const keeper = keeping('kept@example.com')
    const keepersFor = vi.fn((_req: PayloadRequest) => [keeper])
    const { retentionTask } = verification({ keepersFor })

    const { docs, payload, req } = fakeRequest()
    const longAgo = new Date(0).toISOString()
    docs.push(
      { id: 1, email: 'old@example.com', confirmedAt: longAgo, lastSentAt: null },
      { id: 2, email: 'kept@example.com', confirmedAt: longAgo, lastSentAt: null },
    )
    const handler = retentionTask.handler as TaskHandler<{ input: object; output: object }>
    expect(await handler({ req } as Parameters<typeof handler>[0])).toEqual({
      output: { unconfirmed: 0, confirmed: 1 },
    })
    expect(docs.map((doc) => doc.email)).toEqual(['kept@example.com'])
    // Bound to the task's own request, the one its deletes run in (#1903)
    expect(keepersFor).toHaveBeenCalledExactlyOnceWith(req)
    expect(keeper).toHaveBeenCalledExactlyOnceWith(['old@example.com', 'kept@example.com'])
    expect(payload.logger.info).toHaveBeenCalledWith(
      'Retention: deleted 0 unconfirmed and 1 confirmed email confirmations',
    )
  })
})
