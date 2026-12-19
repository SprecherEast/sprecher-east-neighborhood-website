import { vi } from 'vitest'

import type { AccountId } from '../domain/ids'
import type { PendingLink } from '../domain/ports'
import type { SocialFlow } from '../domain/socialCookies'
import type { SocialProvider } from '../domain/socialSignIn'

// The values Google tests use, on any store, so the in-memory fake, the contract's cases and the
// use-case tests make them the same way (#1895, #1896, #1898).

/** The provider the Google card connects and disconnects. */
export const GOOGLE: SocialProvider = 'google'

let made = 0

/** A Google identity (its `sub`) no other call makes, since an identity links one account. */
export const newGoogleSubject = (): string => `google-subject-${++made}`

/**
 * What Google said about the person who uses `email`, as the sign-in callback parks it for the
 * password step: a new identity each time.
 */
export const googleAnswerFor = (email: string): PendingLink => ({
  provider: GOOGLE,
  subject: newGoogleSubject(),
  email,
})

let flowsMade = 0

/**
 * A sign-in flow's checks, new each time, as the provider makes them: bound to `linkTo`, the
 * account a flow connects Google to, or `null` for a sign-in.
 */
export const googleFlow = (
  linkTo: AccountId | null = null,
  provider: SocialProvider = GOOGLE,
): SocialFlow => {
  const n = ++flowsMade
  return {
    provider,
    state: `state-${n}`,
    codeVerifier: `verifier-${n}`,
    nonce: `nonce-${n}`,
    linkAccountId: linkTo,
  }
}

/** The site's own address in the Google tests: where Google sends the person back. */
export const SITE_ADDRESS = 'https://sprechereast.com'

/** Google's sign-in page, where the scripted provider sends the person with the flow's checks. */
export const GOOGLE_SIGN_IN_ADDRESS = 'https://accounts.google.com/o/oauth2/auth'

/** The moment the Google tests run at. */
export const GOOGLE_NOW = new Date('2026-12-05T12:00:00.000Z')

/** How `GOOGLE_NOW` reads in a note to the account, in the site's timezone. */
export const GOOGLE_NOW_IN_NOTE = 'Dec 5, 2026, 6:00 AM CST'

/**
 * Switches Google on for a test, with keys that reach no real Google: the one place tests set
 * them. The test config (`unstubEnvs: true` in `vitest.config.ts`) undoes stubbed env vars before
 * each test starts, so one test's keys, even after a failed assertion, never reach the next, and
 * a caller needs no cleanup of its own.
 */
export function switchGoogleOn(): void {
  vi.stubEnv('GOOGLE_CLIENT_ID', 'google-id')
  vi.stubEnv('GOOGLE_CLIENT_SECRET', 'google-secret')
}
