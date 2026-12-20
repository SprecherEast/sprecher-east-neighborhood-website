import { message, type OutgoingEmail } from '@/platform/lib'
import { getServerSideURL } from '@/platform/lib/getURL'

import type { AccountLinkEmails } from '../domain/ports'
import { RESET_PASSWORD_PATH, VERIFY_ACCOUNT_PATH } from '../paths'
import { toAccountEmail } from './noteEmail'

/**
 * A link to one of the site's own pages with Payload's token in the query string, built from the
 * configured site address, never from the request's Host header. The token is encoded, so it can
 * add no parameter of its own.
 */
function toLinkWithToken(siteUrl: string, page: string, token: string): string {
  const url = new URL(page, siteUrl)
  url.searchParams.set('token', token)
  return url.toString()
}

/** The catalog's sentences of one link email: `<email>.subject`, `.intro`, `.button`, `.outro`. */
type LinkEmailKeys = 'accounts.resetEmail' | 'accounts.confirmEmail'

/**
 * A link email: the intro, the link written out and the outro, with the link as its button, in
 * Accounts' email layout. Payload sends only the HTML, so the link is written out there too, for
 * email apps that hide the button.
 */
function toLinkEmail(keys: LinkEmailKeys, link: string): OutgoingEmail {
  const say = (part: 'subject' | 'intro' | 'button' | 'outro') => {
    // Typed as a catalog key, so a sentence missing from the catalog fails the type check
    const key: Parameters<typeof message>[0] = `${keys}.${part}`
    return message(key)
  }
  return toAccountEmail(say('subject'), [say('intro'), link, say('outro')], {
    label: say('button'),
    href: link,
  })
}

/**
 * The link emails' adapter (#2107): the reset email (Payload's `auth.forgotPassword`) opens the
 * site's reset page and the confirmation email (`auth.verify`, #187, and the sign-up resend, #289)
 * its verify page, never `/admin`, with the token in the link and nowhere else. The sentences are
 * the message catalog's. `siteUrl` is read for each email, as the configured address may be.
 */
export function accountLinkEmails(siteUrl: () => string): AccountLinkEmails {
  return {
    reset: (token) =>
      toLinkEmail('accounts.resetEmail', toLinkWithToken(siteUrl(), RESET_PASSWORD_PATH, token)),
    confirm: (token) =>
      toLinkEmail('accounts.confirmEmail', toLinkWithToken(siteUrl(), VERIFY_ACCOUNT_PATH, token)),
  }
}

/** The link emails on the site's configured address: the one writer of both, wherever sent. */
export const linkEmails = accountLinkEmails(getServerSideURL)
