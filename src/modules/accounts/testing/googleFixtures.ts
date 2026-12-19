import type { SocialProvider } from '../domain/socialSignIn'

// The values Google tests use, on any store: pure, so the in-memory fake, the contract's cases and
// the use-case tests make them the same way (#1895).

/** The provider the Google card connects and disconnects. */
export const GOOGLE: SocialProvider = 'google'

let made = 0

/** A Google identity (its `sub`) no other call makes, since an identity links one account. */
export const newGoogleSubject = (): string => `google-subject-${++made}`

/** The moment the Google tests run at. */
export const GOOGLE_NOW = new Date('2026-12-05T12:00:00.000Z')

/** How `GOOGLE_NOW` reads in a note to the account, in the site's timezone. */
export const GOOGLE_NOW_IN_NOTE = 'Dec 5, 2026, 6:00 AM CST'
