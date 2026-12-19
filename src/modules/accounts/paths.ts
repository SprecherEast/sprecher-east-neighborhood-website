// The addresses of this area's pages and routes, named once for links, redirects, the sitemap and
// the emails Payload sends. A page address is a fact about this website's screens, not a rule
// about accounts, so it lives outside the core (decision 0026 rule L11, #1981): `ui/`, `data/`,
// `cms/` and the entry files import this file, `domain/` and `application/` never do, and
// `index.ts` publishes it to the proxy, the sitemap and other pages. Constants and pure string
// helpers only, importing nothing, so it is safe anywhere.

/** Where a visitor signs in, and where a page that needs an account sends them. */
export const SIGN_IN_PATH = '/login'

/** The signed-in account's own page. */
export const ACCOUNT_PATH = '/account'

/** Where a visitor asks for a link to reset a forgotten password. */
export const FORGOT_PASSWORD_PATH = '/forgot-password'

/** Where that link lands, with `?token=…`. */
export const RESET_PASSWORD_PATH = '/reset-password'

/** Where a visitor creates an account, with `?email=…` when the confirm page sends them. */
export const SIGN_UP_PATH = '/sign-up'

/** Where the link in Payload's verification email lands, with `?token=…`. */
export const VERIFY_ACCOUNT_PATH = '/verify-account'

/** Every page of this module: none belongs in search results or the sitemap (#280). */
export const ACCOUNT_PAGE_PATHS = [
  SIGN_IN_PATH,
  ACCOUNT_PATH,
  FORGOT_PASSWORD_PATH,
  RESET_PASSWORD_PATH,
  SIGN_UP_PATH,
  VERIFY_ACCOUNT_PATH,
] as const

/**
 * The sign-up page's address, with the email to fill in when there is one (the confirm page's
 * "Yes", #187). Only a prefill: the account still needs Payload's own verification link.
 */
export function toSignUpHref(email: string | null): string {
  return email ? `${SIGN_UP_PATH}?${new URLSearchParams({ email })}` : SIGN_UP_PATH
}

/** Where a sign-in with a provider starts. */
export const socialStartPath = (provider: string) => `/auth/${provider}`

/** Where a provider sends the person back, on this site's own address. */
export const socialCallbackPath = (provider: string) => `/auth/${provider}/callback`

/** Where a signed-in neighbor starts connecting Google: a GET form posts here from `/account`. */
export const socialLinkPath = (provider: string) => `/auth/${provider}/link`

/** Where the password step is: the one page `/auth/google/callback` sends the person to. */
export const connectGooglePath = (provider: string) => `/auth/${provider}/connect`
