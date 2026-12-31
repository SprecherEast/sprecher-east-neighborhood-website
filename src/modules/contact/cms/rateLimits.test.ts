import { APIError, type CollectionAfterChangeHook } from 'payload'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { User } from '@/payload-types'
import { sha256Hex } from '@/platform/payload/sha256'
import { recordingEmailSender } from '@/platform/lib/testing/recordingEmailSender'

import { RATE_LIMITS } from '../domain/rateLimits'
import { fakeRequest } from '../testing/fakeRequest'
import { inMemoryContact } from '../testing/inMemoryContact'

/** The limits keep per-process counters, so every test loads a fresh copy. */
async function loadGuards() {
  vi.resetModules()
  return import('./rateLimits')
}

type Guards = Awaited<ReturnType<typeof loadGuards>>
type RateLimitArgs = Parameters<Guards['rateLimitSubmissions']>[0]

const HOUR = 60 * 60 * 1000

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-20T12:00:00.000Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('rateLimitSubmissions', () => {
  const submit = (
    guards: Guards,
    { ip = '203.0.113.7', user = null as User | null, operation = 'create' } = {},
  ) =>
    guards.rateLimitSubmissions({
      data: { form: 1 },
      operation,
      req: { user, headers: new Headers(ip ? { 'x-forwarded-for': ip } : {}) },
    } as unknown as RateLimitArgs)

  const expect429 = (fn: () => unknown) => {
    try {
      fn()
    } catch (error) {
      expect(error).toBeInstanceOf(APIError)
      expect((error as APIError).status).toBe(429)
      return
    }
    throw new Error('expected a 429')
  }

  it('allows 5 submissions per hour from one address, then answers 429', async () => {
    const guards = await loadGuards()
    for (let i = 0; i < 5; i++) expect(submit(guards)).toEqual({ form: 1 })
    expect429(() => submit(guards))
  })

  it('counts each address separately', async () => {
    const guards = await loadGuards()
    for (let i = 0; i < 5; i++) submit(guards)
    expect(submit(guards, { ip: '198.51.100.4' })).toEqual({ form: 1 })
  })

  it('lets the address submit again once the hour has passed', async () => {
    const guards = await loadGuards()
    for (let i = 0; i < 5; i++) submit(guards)
    vi.setSystemTime(Date.now() + HOUR)
    expect(submit(guards)).toEqual({ form: 1 })
  })

  it('never limits admins or editors', async () => {
    const guards = await loadGuards()
    const editor = { id: 1, role: 'editor' } as User
    for (let i = 0; i < 10; i++) expect(submit(guards, { user: editor })).toEqual({ form: 1 })
  })

  it('still limits a signed-in resident', async () => {
    const guards = await loadGuards()
    const resident = { id: 2, role: 'resident' } as User
    for (let i = 0; i < 5; i++) submit(guards, { user: resident })
    expect429(() => submit(guards, { user: resident }))
  })

  it('ignores updates and requests without an address', async () => {
    const guards = await loadGuards()
    for (let i = 0; i < 10; i++) {
      expect(submit(guards, { operation: 'update' })).toEqual({ form: 1 })
      expect(submit(guards, { ip: '' })).toEqual({ form: 1 })
    }
  })
})

describe('capFormEmails', () => {
  it('lets 30 form emails an hour through across all submissions, warning once', async () => {
    const guards = await loadGuards()
    const warn = vi.fn()
    let sent = 0
    for (let i = 0; i < 35; i++) sent += guards.capFormEmails(['email'], { warn }).length
    expect(sent).toBe(30)
    expect(warn).toHaveBeenCalledOnce()
    expect(warn).toHaveBeenCalledWith(
      'Form emails hit the site-wide hourly limit; submissions are still stored',
    )

    vi.setSystemTime(Date.now() + HOUR)
    expect(guards.capFormEmails(['email'], { warn })).toEqual(['email'])
  })

  it('keeps the first emails of a submission when only some fit', async () => {
    const guards = await loadGuards()
    const warn = vi.fn()
    guards.capFormEmails(
      Array.from({ length: 29 }, () => 'earlier'),
      { warn },
    )
    expect(guards.capFormEmails(['owner', 'copy'], { warn })).toEqual(['owner'])
  })
})

describe('takeEmailToAddress (#1663)', () => {
  const { emailsPerAddress, addressWindowMs } = RATE_LIMITS

  /** Asks for `times` emails to `address`, and answers how many were allowed. */
  const take = (guards: Guards, address: string, times: number, warn = vi.fn()) => {
    const req = { payload: { logger: { warn } } } as unknown as Parameters<
      Guards['takeEmailToAddress']
    >[1]
    let allowed = 0
    for (let i = 0; i < times; i++) if (guards.takeEmailToAddress(address, req)) allowed++
    return allowed
  }

  it('lets the allowed number of emails go to one address in the window, then skips the rest', async () => {
    const guards = await loadGuards()
    expect(take(guards, 'ana@example.com', emailsPerAddress + 5)).toBe(emailsPerAddress)
  })

  it('counts the same address however it is typed', async () => {
    const guards = await loadGuards()
    take(guards, 'ana@example.com', emailsPerAddress)
    expect(take(guards, '  Ana@Example.COM ', 1)).toBe(0)
  })

  it('counts each address separately', async () => {
    const guards = await loadGuards()
    take(guards, 'ana@example.com', emailsPerAddress)
    expect(take(guards, 'ben@example.com', 1)).toBe(1)
  })

  it('still skips just before the window ends, and allows again once it has', async () => {
    const guards = await loadGuards()
    const start = Date.now()
    take(guards, 'ana@example.com', emailsPerAddress)
    vi.setSystemTime(start + addressWindowMs - 1)
    expect(take(guards, 'ana@example.com', 1)).toBe(0)
    vi.setSystemTime(start + addressWindowMs)
    expect(take(guards, 'ana@example.com', emailsPerAddress + 1)).toBe(emailsPerAddress)
  })

  it('slides: an email frees its place one window after it was sent', async () => {
    const guards = await loadGuards()
    const start = Date.now()
    take(guards, 'ana@example.com', 1)
    vi.setSystemTime(start + addressWindowMs / 2)
    take(guards, 'ana@example.com', emailsPerAddress - 1)
    vi.setSystemTime(start + addressWindowMs)
    expect(take(guards, 'ana@example.com', 2)).toBe(1)
  })

  it('logs one line per address and window, without the address', async () => {
    const guards = await loadGuards()
    const warn = vi.fn()
    const start = Date.now()
    take(guards, 'ana@example.com', emailsPerAddress + 5, warn)
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'Form emails to one address hit its limit; the email was skipped and the submission is still stored',
    )
    vi.setSystemTime(start + addressWindowMs - 1)
    take(guards, 'ana@example.com', 1, warn)
    expect(warn).toHaveBeenCalledOnce()
    vi.setSystemTime(start + addressWindowMs)
    take(guards, 'ana@example.com', emailsPerAddress + 1, warn)
    expect(warn).toHaveBeenCalledTimes(2)
  })

  it('counts the plus-addressed aliases of one inbox together', async () => {
    const guards = await loadGuards()
    expect(take(guards, 'name+1@example.com', 1)).toBe(1)
    expect(take(guards, 'Name+2@Example.com', 1)).toBe(1)
    expect(take(guards, 'name@example.com', emailsPerAddress)).toBe(emailsPerAddress - 2)
    expect(take(guards, 'name+3@example.com', 1)).toBe(0)
  })

  it('leaves a plus in the domain part alone', async () => {
    const guards = await loadGuards()
    take(guards, 'ana@ex+ample.com', emailsPerAddress)
    expect(take(guards, 'ana@example.com', 1)).toBe(1)
    expect(take(guards, 'ana@ex+ample.com', 1)).toBe(0)
  })

  it('keeps only a hash of the trimmed, lower-cased address', async () => {
    const guards = await loadGuards()
    // The fresh copy of the counter class the reloaded limits use
    const { SlidingWindowCounter } = await import('@/platform/lib')
    const keys: string[] = []
    for (const method of ['room', 'record', 'tryTake'] as const) {
      const original = SlidingWindowCounter.prototype[method] as (...a: unknown[]) => unknown
      vi.spyOn(SlidingWindowCounter.prototype, method).mockImplementation(function (
        this: unknown,
        ...args: unknown[]
      ) {
        keys.push(String(args[0]))
        return original.apply(this, args)
      })
    }
    take(guards, ' Ana@Example.com ', emailsPerAddress + 1)
    take(guards, 'ana+news@example.com', 1)
    take(guards, 'ben@ex+ample.com', 1)
    vi.restoreAllMocks()
    expect(keys.length).toBeGreaterThan(0)
    // An address with no tag is hashed as stored; a tag is dropped; a plus in the domain stays
    expect(new Set(keys)).toEqual(
      new Set([sha256Hex('ana@example.com'), sha256Hex('ben@ex+ample.com')]),
    )
  })
})

describe('the per-address limit in the hooks that email the sender (#1663)', () => {
  type AfterArgs = Parameters<CollectionAfterChangeHook>[0]
  const heldEmail = { to: 'info@example.org', subject: 'Website message', html: '<p>Hi</p>' }

  /** Fresh copies of both hooks, sharing one fresh count, and a confirmer that records requests. */
  async function loadHooks(flows = inMemoryContact(), flowsFor = () => flows) {
    vi.resetModules()
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://sprechereast.com')
    const confirmer = { isConfirmed: vi.fn(async () => false), request: vi.fn(async () => {}) }
    const { requestSenderConfirmation } = await import('./senderEmail')
    const { acknowledgeConfirmedSender } = await import('./acknowledgeSender')
    const sender = recordingEmailSender()
    return {
      confirmer,
      sent: sender.sent,
      requestConfirmation: requestSenderConfirmation(() => confirmer, flowsFor),
      acknowledgeConfirmedSender: acknowledgeConfirmedSender(() => sender),
    }
  }

  it('asks one address at most the allowed number of times, and still holds every message’s emails', async () => {
    const total = RATE_LIMITS.emailsPerAddress + 2
    const data = { senderEmail: 'ana@example.com', emailConfirmed: false, heldEmails: null }
    const messages = Array.from({ length: total }, (_, i) => ({ ...data, id: `${i + 1}` }))
    const { confirmer, requestConfirmation } = await loadHooks(inMemoryContact({}, { messages }))
    const { payload, req } = fakeRequest()
    const answers: Array<[unknown, unknown]> = []
    for (const doc of messages) {
      req.context.heldFormEmails = [heldEmail]
      answers.push([
        await requestConfirmation({ data, doc, operation: 'create', req } as unknown as AfterArgs),
        doc,
      ])
    }
    expect(confirmer.request).toHaveBeenCalledTimes(RATE_LIMITS.emailsPerAddress)
    // Same answer and same stored message whether or not the email was skipped
    for (const [answer, doc] of answers) expect(answer).toBe(doc)
    expect(messages.map((message) => message.heldEmails)).toEqual(Array(total).fill([heldEmail]))
    expect(payload.logger.warn).toHaveBeenCalledOnce()
    expect(JSON.stringify(payload.logger.warn.mock.calls)).not.toContain('ana@example.com')
  })

  it('counts the confirmation request and the thank-you together', async () => {
    const { confirmer, sent, requestConfirmation, acknowledgeConfirmedSender } = await loadHooks()
    const { req } = fakeRequest()
    const send = (hook: CollectionAfterChangeHook, id: number, emailConfirmed: boolean) =>
      hook({
        data: { senderEmail: 'ana@example.com', emailConfirmed },
        doc: { id },
        operation: 'create',
        req,
      } as unknown as AfterArgs)
    for (let id = 1; id < RATE_LIMITS.emailsPerAddress; id++)
      await send(requestConfirmation, id, false)
    await send(acknowledgeConfirmedSender, 10, true)
    await send(acknowledgeConfirmedSender, 11, true)
    expect(confirmer.request.mock.calls.length + sent.length).toBe(RATE_LIMITS.emailsPerAddress)
    expect(sent).toHaveLength(1)
  })
})
