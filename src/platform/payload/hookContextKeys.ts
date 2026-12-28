// The keys server code sets in a Payload operation's `context` so a collection's hook or field
// guard can tell it from a request. Payload starts every REST and GraphQL request with an empty
// context, so no HTTP caller can set them. Both sides import them from here: the `data/` file that
// sets a key and the `cms/` hook that reads it may not import each other, and the domain names no
// Payload vocabulary (decision 0026, rule L2, #1906). The values are unchanged from when each
// lived in Accounts' domain.

/**
 * Set by the public sign-up's create, so the first-account rule skips it: the public sign-up
 * always makes a guest, and only Payload's own first registration makes an admin (#354).
 */
export const SIGN_UP_CONTEXT = 'signUp'

/**
 * Set in the context of every create from a sign-in provider: the users collection then forces
 * the guest role (`guestOnlyFromProviders`, #188).
 */
export const SOCIAL_SIGN_IN_CONTEXT = 'socialSignIn'

/** Marks a password change whose current password was checked just before it (#233). */
export const CURRENT_PASSWORD_CONFIRMED = 'accounts.currentPasswordConfirmed'

/**
 * Marks an email change whose new address was confirmed by link (#555, built in #553's
 * change-your-email flow).
 */
export const NEW_EMAIL_CONFIRMED = 'accounts.newEmailConfirmed'

/**
 * Set while AI agent access ends a client's or a family's tokens, so the tokens collection's hook
 * does not start another revocation for each row that one changes (#1501, #1936).
 */
export const REVOKING_OAUTH_FAMILY = 'revokingOAuthFamily'
