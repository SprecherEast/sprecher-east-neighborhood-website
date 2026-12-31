import { describe, expect, it } from 'vitest'

import {
  ACCOUNT_PAGE_PATHS,
  ACCOUNT_PATH,
  connectGooglePath,
  FORGOT_PASSWORD_PATH,
  RESET_PASSWORD_PATH,
  SIGN_IN_PATH,
  SIGN_UP_PATH,
  socialCallbackPath,
  socialLinkPath,
  socialStartPath,
  toSignUpHref,
  VERIFY_ACCOUNT_PATH,
} from './paths'

// Every address of the area, written out (#1981): they left the core unchanged, and links,
// redirects, the emails, the proxy and the sitemap still land on these.
describe('the page addresses', () => {
  it('are the same six pages', () => {
    expect([
      SIGN_IN_PATH,
      ACCOUNT_PATH,
      FORGOT_PASSWORD_PATH,
      RESET_PASSWORD_PATH,
      SIGN_UP_PATH,
      VERIFY_ACCOUNT_PATH,
    ]).toEqual([
      '/login',
      '/account',
      '/forgot-password',
      '/reset-password',
      '/sign-up',
      '/verify-account',
    ])
    expect(ACCOUNT_PAGE_PATHS).toEqual([
      '/login',
      '/account',
      '/forgot-password',
      '/reset-password',
      '/sign-up',
      '/verify-account',
    ])
  })

  it('name the provider routes for each provider', () => {
    expect(socialStartPath('google')).toBe('/auth/google')
    expect(socialCallbackPath('google')).toBe('/auth/google/callback')
    expect(socialLinkPath('google')).toBe('/auth/google/link')
    expect(connectGooglePath('google')).toBe('/auth/google/connect')
  })
})

describe('toSignUpHref', () => {
  it('fills in the email, encoded', () => {
    expect(toSignUpHref('ana+news@example.com')).toBe('/sign-up?email=ana%2Bnews%40example.com')
  })

  it('is the plain sign-up page without one', () => {
    expect(toSignUpHref(null)).toBe('/sign-up')
  })
})
