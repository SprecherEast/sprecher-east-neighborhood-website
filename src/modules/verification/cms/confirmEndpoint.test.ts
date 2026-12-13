import { describe, expect, it } from 'vitest'

import { fakeConfirmationFlows } from '../testing/fakeConfirmationFlows'
import { confirmPost as post, fakeRequest } from '../testing/fakeRequest'
import { confirmEndpoint } from './confirmEndpoint'

describe('confirmEndpoint', () => {
  it('is POST /confirm on the collection', () => {
    const endpoint = confirmEndpoint(fakeConfirmationFlows().flowsFor)
    expect([endpoint.method, endpoint.path]).toEqual(['post', '/confirm'])
  })

  it('hands the flows of its own request the client IP, the robot-check token and the link’s token', async () => {
    const { flows, flowsFor } = fakeConfirmationFlows()
    const req = post({ token: 'abc' }, fakeRequest(), 'human')
    await confirmEndpoint(flowsFor).handler(req)
    expect(flowsFor).toHaveBeenCalledExactlyOnceWith(req)
    expect(flows.confirmFromLink).toHaveBeenCalledExactlyOnceWith({
      token: 'abc',
      clientIp: '203.0.113.7',
      humanToken: 'human',
    })
  })

  it('hands no token for a missing or unreadable body, and no IP or robot token when there is none', async () => {
    const { flows, flowsFor } = fakeConfirmationFlows()
    const endpoint = confirmEndpoint(flowsFor)
    for (const body of [{}, null, 'not json']) {
      await endpoint.handler(post(body, fakeRequest({ ip: null })))
    }
    for (const [attempt] of flows.confirmFromLink.mock.calls) {
      expect(attempt).toEqual({ token: null, clientIp: null, humanToken: null })
    }
    expect(flows.confirmFromLink).toHaveBeenCalledTimes(3)
  })

  it('answers the link’s outcome as JSON, with the address once it is confirmed', async () => {
    const { flowsFor } = fakeConfirmationFlows({
      confirmFromLink: async () => ({ outcome: 'confirmed', email: 'ana@example.com' }),
    })
    const response = await confirmEndpoint(flowsFor).handler(post({ token: 'a'.repeat(43) }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ outcome: 'confirmed', email: 'ana@example.com' })
  })

  it('answers 429 with today’s message when the connection made too many tries', async () => {
    const { flowsFor } = fakeConfirmationFlows({
      confirmFromLink: async () => ({ refused: 'too-many-tries' }),
    })
    const response = await confirmEndpoint(flowsFor).handler(post({ token: 'x' }))
    expect(response.status).toBe(429)
    expect(await response.json()).toEqual({ error: 'Too many tries. Please wait and try again.' })
  })

  it('answers 400 when the robot check refused, logging why and never the token (#303)', async () => {
    const { flowsFor } = fakeConfirmationFlows({
      confirmFromLink: async () => ({ refused: 'robot-check', reason: 'bad' }),
    })
    const fake = fakeRequest()
    const token = 'a'.repeat(43)
    const response = await confirmEndpoint(flowsFor).handler(post({ token }, fake, 'bot'))
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'robot-check' })
    expect(fake.payload.logger.warn).toHaveBeenCalledExactlyOnceWith(
      'Robot check refused an email confirmation: bad',
    )
    expect(JSON.stringify(fake.payload.logger.warn.mock.calls)).not.toContain(token)
  })

  it('answers 500 with a fixed message when a flow fails, logging only the kind of failure', async () => {
    const { flowsFor } = fakeConfirmationFlows({
      confirmFromLink: async () => {
        throw new Error('SQLITE_BUSY for ana@example.com')
      },
    })
    const fake = fakeRequest()
    const response = await confirmEndpoint(flowsFor).handler(post({ token: 'a'.repeat(43) }, fake))
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: 'Something went wrong.' })
    expect(fake.payload.logger.error).toHaveBeenCalledExactlyOnceWith(
      'Confirming an email failed (Error)',
    )
  })
})
