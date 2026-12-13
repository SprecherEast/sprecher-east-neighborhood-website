import type { CollectionAfterChangeHook } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { recordingEmailSender } from '@/platform/lib/testing/recordingEmailSender'

import { RATE_LIMITS } from '../domain/rateLimits'
import { fakeSubmissions } from '../testing/fakeSubmissions'

type AfterArgs = Parameters<CollectionAfterChangeHook>[0]

// The site-wide email cap is module state: each test gets a fresh one, and a fresh recording
// sender in place of the email adapter (#1808)
const load = async () => {
  vi.resetModules()
  const sender = recordingEmailSender()
  const { acknowledgeConfirmedSender } = await import('./acknowledgeSender')
  return { hook: acknowledgeConfirmedSender(() => sender), sender, sent: sender.sent }
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://sprechereast.com')
})

const run = async (data: Record<string, unknown>, operation = 'create') => {
  const { hook, sent } = await load()
  const fake = fakeSubmissions()
  const doc = { id: 7 }
  const result = await hook({ data, doc, operation, req: fake.req } as unknown as AfterArgs)
  return { ...fake, sent, result, doc }
}

describe('acknowledgeConfirmedSender (#274)', () => {
  it('tells a sender confirmed before that their message arrived, in fixed text', async () => {
    const { sent, result, doc } = await run({
      senderEmail: 'ana@example.com',
      emailConfirmed: true,
      submissionData: [{ field: 'message', value: '<b>Typed by the visitor</b>' }],
    })
    expect(result).toBe(doc)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ to: 'ana@example.com', subject: 'We received your message' })
    expect(String(sent[0]?.text)).toContain('We received your message')
    expect(JSON.stringify(sent[0])).not.toContain('Typed by the visitor')
  })

  it('sends nothing to an unconfirmed sender (the welcome email follows the click), without an address, or on update', async () => {
    const unconfirmed = await run({ senderEmail: 'ana@example.com', emailConfirmed: false })
    const noAddress = await run({ senderEmail: null, emailConfirmed: true })
    const update = await run({ senderEmail: 'ana@example.com', emailConfirmed: true }, 'update')
    expect([...unconfirmed.sent, ...noAddress.sent, ...update.sent]).toEqual([])
  })

  it('logs a failed send without the address, and keeps the message', async () => {
    const { hook, sender, sent } = await load()
    const { payload, req } = fakeSubmissions()
    sender.failNext(new Error('SMTP down for ana@example.com'))
    const doc = { id: 7 }
    const result = await hook({
      data: { senderEmail: 'ana@example.com', emailConfirmed: true },
      doc,
      operation: 'create',
      req,
    } as unknown as AfterArgs)
    expect(result).toBe(doc)
    expect(sent).toEqual([])
    expect(payload.logger.error).toHaveBeenCalledWith(
      'Acknowledgment of form submission 7 could not be sent (Error)',
    )
  })

  it('thanks one address at most the per-address number of times, answering the same past it (#1663)', async () => {
    const { hook, sent } = await load()
    const { payload, req } = fakeSubmissions()
    const answers: Array<[unknown, { id: number }]> = []
    for (let id = 1; id <= RATE_LIMITS.emailsPerAddress + 2; id++) {
      const doc = { id }
      const data = { senderEmail: 'ana@example.com', emailConfirmed: true }
      answers.push([
        await hook({ data, doc, operation: 'create', req } as unknown as AfterArgs),
        doc,
      ])
    }
    expect(sent).toHaveLength(RATE_LIMITS.emailsPerAddress)
    for (const [answer, doc] of answers) expect(answer).toBe(doc)
    expect(payload.logger.warn).toHaveBeenCalledOnce()
    expect(JSON.stringify(payload.logger.warn.mock.calls)).not.toContain('ana@example.com')

    // Another neighbor is not affected
    await hook({
      data: { senderEmail: 'ben@example.com', emailConfirmed: true },
      doc: { id: 99 },
      operation: 'create',
      req,
    } as unknown as AfterArgs)
    expect(sent.at(-1)).toMatchObject({ to: 'ben@example.com' })
  })

  it('thanks an alias at the address as typed, counting it with its inbox (#1663)', async () => {
    const { hook, sent } = await load()
    const { req } = fakeSubmissions()
    const send = (senderEmail: string, id: number) =>
      hook({
        data: { senderEmail, emailConfirmed: true },
        doc: { id },
        operation: 'create',
        req,
      } as unknown as AfterArgs)
    await send('ana+news@example.com', 1)
    expect(sent[0]).toMatchObject({ to: 'ana+news@example.com' })
    for (let id = 2; id <= RATE_LIMITS.emailsPerAddress + 1; id++) await send('ana@example.com', id)
    expect(sent).toHaveLength(RATE_LIMITS.emailsPerAddress)
  })
})
