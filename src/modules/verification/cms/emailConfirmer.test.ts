import type { PayloadRequest } from 'payload'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeConfirmationFlows } from '../testing/fakeConfirmationFlows'
import { fakeRequest } from '../testing/fakeRequest'
import { emailConfirmer } from './emailConfirmer'

const NOW = Date.parse('2026-10-22T12:00:00.000Z')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

/** The request `flowsFor` was asked with on its `call`th call. */
const askedWith = (flowsFor: { mock: { calls: [PayloadRequest][] } }, call = 0) =>
  flowsFor.mock.calls[call]?.[0]

describe('emailConfirmer.isConfirmed', () => {
  it('answers what the flows say for the address', async () => {
    const { flows, flowsFor } = fakeConfirmationFlows({ isConfirmed: async () => true })
    expect(await emailConfirmer(flowsFor).isConfirmed('Ana@Example.com', fakeRequest().req)).toBe(
      true,
    )
    expect(flows.isConfirmed).toHaveBeenCalledExactlyOnceWith('Ana@Example.com')
  })

  it('counts as unconfirmed when the flow fails, logging no address', async () => {
    const { flowsFor } = fakeConfirmationFlows({
      isConfirmed: async () => {
        throw new TypeError('SELECT … ana@example.com')
      },
    })
    const { payload, req } = fakeRequest()
    expect(await emailConfirmer(flowsFor).isConfirmed('ana@example.com', req)).toBe(false)
    expect(payload.logger.error).toHaveBeenCalledExactlyOnceWith(
      'Checking an email confirmation failed (TypeError)',
    )
  })
})

describe('emailConfirmer.request', () => {
  it('asks the flows with the client IP, and logs nothing once a link is sent', async () => {
    const { flows, flowsFor } = fakeConfirmationFlows()
    const { payload, req } = fakeRequest()
    await emailConfirmer(flowsFor).request('ana@example.com', req)
    expect(flows.request).toHaveBeenCalledExactlyOnceWith('ana@example.com', {
      clientIp: '203.0.113.7',
    })
    expect(payload.logger.warn).not.toHaveBeenCalled()
  })

  it('hands no client IP when the request has none', async () => {
    const { flows, flowsFor } = fakeConfirmationFlows()
    await emailConfirmer(flowsFor).request('ana@example.com', fakeRequest({ ip: null }).req)
    expect(flows.request).toHaveBeenCalledWith('ana@example.com', { clientIp: null })
  })

  it('logs nothing for an address already confirmed', async () => {
    const { flowsFor } = fakeConfirmationFlows({ request: async () => 'already-confirmed' })
    const { payload, req } = fakeRequest()
    await emailConfirmer(flowsFor).request('ana@example.com', req)
    expect(payload.logger.warn).not.toHaveBeenCalled()
  })

  it.each(['invalid-address', 'address-limit', 'connection-limit', 'site-limit'] as const)(
    'logs why nothing was sent (%s), without the address',
    async (outcome) => {
      const { flowsFor } = fakeConfirmationFlows({ request: async () => outcome })
      const { payload, req } = fakeRequest()
      await emailConfirmer(flowsFor).request('ana@example.com', req)
      expect(payload.logger.warn).toHaveBeenCalledExactlyOnceWith(
        `No confirmation email sent: ${outcome}`,
      )
    },
  )

  it('never throws, so the message that asked is kept', async () => {
    const { flowsFor } = fakeConfirmationFlows({
      request: async () => {
        throw new Error('SMTP down for ana@example.com')
      },
    })
    const { payload, req } = fakeRequest()
    await expect(emailConfirmer(flowsFor).request('ana@example.com', req)).resolves.toBeUndefined()
    expect(payload.logger.error).toHaveBeenCalledExactlyOnceWith(
      'Requesting an email confirmation failed (Error)',
    )
  })
})

describe('emailConfirmer and the caller’s transaction', () => {
  it('asks for the flows of a request with no transaction, and leaves the caller’s alone', async () => {
    const { flowsFor } = fakeConfirmationFlows()
    const { req } = fakeRequest()
    req.transactionID = 'caller-tx'

    await emailConfirmer(flowsFor).isConfirmed('ana@example.com', req)
    await emailConfirmer(flowsFor).request('ana@example.com', req)

    expect(flowsFor).toHaveBeenCalledTimes(2)
    for (const call of [0, 1]) {
      const own = askedWith(flowsFor, call)
      expect(own?.transactionID).toBeUndefined()
      expect(own?.payload).toBe(req.payload)
      expect(own?.headers).toBe(req.headers)
    }
    expect(req.transactionID).toBe('caller-tx')
  })
})
