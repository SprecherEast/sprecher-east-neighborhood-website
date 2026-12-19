import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AccountId } from '../domain/ids'
import { ACCOUNTS, ADA, GRACE } from '../testing/contract/fixtures'
import { GOOGLE, newGoogleSubject, switchGoogleOn } from '../testing/googleFixtures'
import { inMemoryAccountStore, type InMemoryAccountStore } from '../testing/inMemoryAccountStore'
import { getGoogleConnection } from './getGoogleConnection'

// The account page's Google card (#1338) on the in-memory store's provider links (#1895): off
// without Google's keys, otherwise whether this account has Google.

let store: InMemoryAccountStore
let ada: AccountId
let grace: AccountId

beforeEach(() => {
  switchGoogleOn()
  store = inMemoryAccountStore(ACCOUNTS)
  ada = store.idOf(ADA.email)
  grace = store.idOf(GRACE.email)
})
afterEach(() => {
  vi.unstubAllEnvs()
})

describe('getGoogleConnection', () => {
  it('offers the button to an account with no Google, and says connected once it has one', async () => {
    expect(await getGoogleConnection(store.providerLinks, ada)).toBe('available')

    await store.providerLinks.link(ada, GOOGLE, newGoogleSubject())

    expect(await getGoogleConnection(store.providerLinks, ada)).toBe('connected')
    expect(await getGoogleConnection(store.providerLinks, grace)).toBe('available')
  })

  it('is off without Google’s keys, linked or not, and reads no link then', async () => {
    await store.providerLinks.link(ada, GOOGLE, newGoogleSubject())
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '')
    const isLinked = vi.spyOn(store.providerLinks, 'isLinked')

    expect(await getGoogleConnection(store.providerLinks, ada)).toBe('off')
    expect(await getGoogleConnection(store.providerLinks, grace)).toBe('off')

    expect(isLinked).not.toHaveBeenCalled()
  })
})
