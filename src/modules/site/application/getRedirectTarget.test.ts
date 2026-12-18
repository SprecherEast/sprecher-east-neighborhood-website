import { describe, expect, it } from 'vitest'

import { inMemoryRedirectStores, type FakeRedirects } from '../testing/inMemoryRedirectStore'
import {
  ABOUT_ADDRESS,
  ABOUT_PAGE,
  OFF_SITE_ADDRESS,
  OLD_ADDRESS,
  OLD_TO_ABOUT,
  TYPED_ADDRESS,
} from '../testing/redirectFixtures'

import { getRedirectTarget } from './getRedirectTarget'

/**
 * The use case's decisions, on the in-memory fake: what the store holds is given as the store
 * gives it, so these cases need no Payload. What each store promises is the contract's
 * (`testing/redirectStoreContract.ts`).
 */

const follow = (held: FakeRedirects, address = OLD_ADDRESS) => {
  const { redirects, itemAddresses } = inMemoryRedirectStores(held)
  return getRedirectTarget(redirects, itemAddresses, address)
}

/** The fake with the About page published at `address`, or with none. */
const aboutAt = (address: string | null): FakeRedirects => ({
  ...OLD_TO_ABOUT,
  items: [{ ...ABOUT_PAGE, address }],
})

describe('getRedirectTarget', () => {
  it('is null when no redirect starts at the address', async () => {
    expect(await follow(OLD_TO_ABOUT, '/other')).toBeNull()
  })

  it.each([TYPED_ADDRESS, OFF_SITE_ADDRESS])(
    'sends a redirect to the address %j an editor typed there, on the site or off it',
    async (address) => {
      const held: FakeRedirects = {
        redirects: [{ from: OLD_ADDRESS, to: { kind: 'address', address } }],
      }

      expect(await follow(held)).toBe(address)
    },
  )

  it('sends a redirect to an item to the address it is published at', async () => {
    expect(await follow(OLD_TO_ABOUT)).toBe(ABOUT_ADDRESS)
  })

  it('is null when the item has no address a visitor may see, so nothing leaks', async () => {
    expect(await follow(aboutAt(null))).toBeNull()
  })

  it('follows no redirect that leads back to the address asked for', async () => {
    const held: FakeRedirects = {
      ...OLD_TO_ABOUT,
      redirects: [{ from: ABOUT_ADDRESS, to: { kind: 'item', item: ABOUT_PAGE } }],
    }

    expect(await follow(held, ABOUT_ADDRESS)).toBeNull()
  })

  it.each(['//evil.example', '/\\evil.example', OFF_SITE_ADDRESS, 'about'])(
    'follows no redirect to an item whose address %j is no path on this site',
    async (address) => {
      expect(await follow(aboutAt(address))).toBeNull()
    },
  )

  it('is null when the redirect leads nowhere', async () => {
    expect(await follow({ redirects: [{ from: OLD_ADDRESS, to: null }] })).toBeNull()
  })
})
