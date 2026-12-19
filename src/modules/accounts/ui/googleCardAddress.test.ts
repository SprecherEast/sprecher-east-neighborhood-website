import { describe, expect, it } from 'vitest'

import type { GoogleCardResult } from '../domain/googleLink'
import { googleCardPath } from './googleCardAddress'

// The account page with the Google card's report, written out (#1981): the core answers how a
// connect or a disconnect ended in its own words, and this is the address the card reads it from.
describe('googleCardPath', () => {
  it.each<[GoogleCardResult, string]>([
    ['linked', '/account?social=linked'],
    ['taken', '/account?social=taken'],
    ['sign-in-again', '/account?social=sign-in-again'],
    ['failed', '/account?social=failed'],
    ['too-many', '/account?social=too-many'],
    ['disconnected', '/account?social=disconnected'],
  ])('reports %s on the account page', (result, address) => {
    expect(googleCardPath(result)).toBe(address)
  })
})
