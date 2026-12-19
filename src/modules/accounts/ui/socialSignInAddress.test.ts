import { describe, expect, it } from 'vitest'

import type { LinkResult } from '../domain/googleLink'
import type { SocialSignInFailure } from '../domain/socialSignIn'
import { GOOGLE, GOOGLE_SIGN_IN_ADDRESS, SITE_ADDRESS } from '../testing/googleFixtures'
import { socialReturnAddress, socialSignInAddress } from './socialSignInAddress'

// Every address the `/auth/` routes redirect to, written out (#1904): the use cases answer
// outcomes, and these are the addresses the routes sent the person to before they did, query
// strings and all.

describe('socialSignInAddress', () => {
  it('sends the person on to the provider’s own page, exactly as the provider gave it', () => {
    const url = new URL(`${GOOGLE_SIGN_IN_ADDRESS}?redirect_uri=x&state=s`)
    expect(socialSignInAddress({ kind: 'to-provider', url })).toBe(
      'https://accounts.google.com/o/oauth2/auth?redirect_uri=x&state=s',
    )
  })

  it('sends a signed-in person to their account page', () => {
    expect(socialSignInAddress({ kind: 'signed-in' })).toBe('/account')
  })

  it('sends a connect with nothing to start back to the account page, with no code', () => {
    expect(socialSignInAddress({ kind: 'link-not-started' })).toBe('/account')
  })

  it('sends the password step to its page for the provider', () => {
    expect(socialSignInAddress({ kind: 'ask-password', provider: GOOGLE })).toBe(
      '/auth/google/connect',
    )
  })

  it.each<[SocialSignInFailure, string]>([
    ['failed', '/login?social=failed'],
    ['no-email', '/login?social=no-email'],
    ['unavailable', '/login?social=unavailable'],
    ['too-many', '/login?social=too-many'],
  ])('sends a sign-in refused as %s to the log-in page with its code', (failure, address) => {
    expect(socialSignInAddress({ kind: 'sign-in-refused', failure })).toBe(address)
  })

  it.each<[LinkResult, string]>([
    ['linked', '/account?social=linked'],
    ['taken', '/account?social=taken'],
    ['sign-in-again', '/account?social=sign-in-again'],
    ['failed', '/account?social=failed'],
    ['too-many', '/account?social=too-many'],
  ])('sends a connect that ended as %s to the account page with its code', (result, address) => {
    expect(socialSignInAddress({ kind: 'link-ended', result })).toBe(address)
  })
})

describe('socialReturnAddress', () => {
  it('is the provider’s callback on the site’s own address', () => {
    expect(socialReturnAddress(GOOGLE, SITE_ADDRESS).href).toBe(
      'https://sprechereast.com/auth/google/callback',
    )
  })

  it('carries the query string the provider answered with', () => {
    expect(socialReturnAddress(GOOGLE, SITE_ADDRESS, '?code=c&state=s').href).toBe(
      'https://sprechereast.com/auth/google/callback?code=c&state=s',
    )
  })

  it('keeps the site’s own host whatever the query string holds', () => {
    const address = socialReturnAddress(GOOGLE, SITE_ADDRESS, '?next=//evil.example/x')
    expect(address.origin).toBe('https://sprechereast.com')
    expect(address.pathname).toBe('/auth/google/callback')
  })
})
