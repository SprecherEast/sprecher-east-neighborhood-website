import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { AccountId } from '../domain/ids'
import { ACCOUNTS, ADA, GRACE } from '../testing/contract/fixtures'
import { GOOGLE, newGoogleSubject } from '../testing/googleFixtures'
import { inMemoryAccountStore, type InMemoryAccountStore } from '../testing/inMemoryAccountStore'
import { getGoogleConnection } from './getGoogleConnection'

// The account page's Google card (#1338) on the in-memory store's provider links (#1895): off
// when the composition root says Google has no keys (#1904), otherwise whether this account has
// Google.

let store: InMemoryAccountStore
let ada: AccountId
let grace: AccountId

beforeEach(() => {
  store = inMemoryAccountStore(ACCOUNTS)
  ada = store.idOf(ADA.email)
  grace = store.idOf(GRACE.email)
})

describe('getGoogleConnection', () => {
  it('offers the button to an account with no Google, and says connected once it has one', async () => {
    expect(await getGoogleConnection(store.providerLinks, true, ada)).toBe('available')

    await store.providerLinks.link(ada, GOOGLE, newGoogleSubject())

    expect(await getGoogleConnection(store.providerLinks, true, ada)).toBe('connected')
    expect(await getGoogleConnection(store.providerLinks, true, grace)).toBe('available')
  })

  it('is off when Google is off, linked or not, and reads no link then', async () => {
    await store.providerLinks.link(ada, GOOGLE, newGoogleSubject())
    const isLinked = vi.spyOn(store.providerLinks, 'isLinked')

    expect(await getGoogleConnection(store.providerLinks, false, ada)).toBe('off')
    expect(await getGoogleConnection(store.providerLinks, false, grace)).toBe('off')

    expect(isLinked).not.toHaveBeenCalled()
  })
})
