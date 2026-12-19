import type { SocialSignInOutcome } from '../application/socialSignIn'
import { connectGooglePath, googleCardPath } from '../domain/googleLink'
import { ACCOUNT_PATH, SIGN_IN_PATH } from '../domain/paths'
import {
  SOCIAL_RESULT_PARAM,
  socialCallbackPath,
  type SocialProvider,
} from '../domain/socialSignIn'

// The site's own addresses for a provider sign-in (#1904): the use cases answer outcomes in the
// area's words and read no site address, and the composition root (`server.ts`) uses these two to
// build what it hands them and to turn what they answer into where the `/auth/` routes redirect.

/**
 * Where the `/auth/` routes send the person after a provider sign-in or a connect from the
 * account page: the provider's own page, the account page, the password step, the log-in page
 * with a fixed `?social=` code, or the account page with its Google card's code.
 */
export function socialSignInAddress(outcome: SocialSignInOutcome): string {
  switch (outcome.kind) {
    case 'to-provider':
      return outcome.url.href
    case 'signed-in':
    case 'link-not-started':
      return ACCOUNT_PATH
    case 'ask-password':
      return connectGooglePath(outcome.provider)
    case 'sign-in-refused':
      return `${SIGN_IN_PATH}?${SOCIAL_RESULT_PARAM}=${outcome.failure}`
    case 'link-ended':
      return googleCardPath(outcome.result)
  }
}

/**
 * The address on this site the provider sends the person back to, from the site's address
 * (`site`, never the request's Host); with `search`, the query string the provider answered with.
 */
export const socialReturnAddress = (provider: SocialProvider, site: string, search = ''): URL =>
  new URL(`${socialCallbackPath(provider)}${search}`, site)
