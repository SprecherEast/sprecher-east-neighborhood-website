import { describe, expect, it } from 'vitest'

import { CONFIRM_API_PATH } from '../domain/paths'
import { fakeConfirmationFlows } from '../testing/fakeConfirmationFlows'
import { createEmailConfirmations } from './emailConfirmations'

describe('the email-confirmations collection', () => {
  // The browser posts to `CONFIRM_API_PATH`, a plain address in domain/; Payload serves the
  // endpoint at /api/<slug><path>. The three are written apart, so this holds them together (#1900)
  it('serves its confirm endpoint at the address the Confirm button posts to', () => {
    const collection = createEmailConfirmations({ flowsFor: fakeConfirmationFlows().flowsFor })
    const endpoints = Array.isArray(collection.endpoints) ? collection.endpoints : []
    const posts = endpoints
      .filter((endpoint) => endpoint.method === 'post')
      .map((endpoint) => `/api/${collection.slug}${endpoint.path}`)

    expect(posts).toEqual([CONFIRM_API_PATH])
  })

  it('keeps its slug and address, so its table, admin and stored data stay the same', () => {
    const collection = createEmailConfirmations({ flowsFor: fakeConfirmationFlows().flowsFor })
    expect(collection.slug).toBe('email-confirmations')
    expect(CONFIRM_API_PATH).toBe('/api/email-confirmations/confirm')
  })
})
