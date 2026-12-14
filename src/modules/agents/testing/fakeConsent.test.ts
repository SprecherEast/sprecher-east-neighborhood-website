import { describe, expect, it } from 'vitest'

import { describeConsentTicketsContract } from './consentTicketsContract'
import { fakeConsentTickets, fakeViewers } from './fakeConsent'

/** The fake tickets against the consent tickets' contract, and the fake viewers' one rule. */
describeConsentTicketsContract('the fake', async () => fakeConsentTickets())

describe('fakeViewers', () => {
  const admin = { id: '1', role: 'admin' } as const

  it('signs the account in on a request from this site', async () => {
    const headers = new Headers({ 'sec-fetch-site': 'same-origin' })
    expect(await fakeViewers(admin).viewerOf(headers)).toEqual(admin)
  })

  it('signs nobody in on a request from another site', async () => {
    const headers = new Headers({ 'sec-fetch-site': 'cross-site' })
    expect(await fakeViewers(admin).viewerOf(headers)).toBeNull()
  })
})
