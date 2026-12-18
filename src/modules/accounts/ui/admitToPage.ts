import { notFound, redirect } from 'next/navigation'

import { SIGN_IN_PATH } from '../domain/paths'
import type { AccessVerdict, CurrentUser } from '../domain/types'

/**
 * A page's answer to an access verdict (#1888), on the server: the signed-in user when the page
 * may open; for a visitor, the redirect to the sign-in page; for anyone else, the 404 page, so a
 * page they may not use stays hidden. Only a yes opens the page: any other verdict ends it.
 */
export function admitToPage(verdict: AccessVerdict): CurrentUser {
  if (verdict.ok === true) return verdict.user
  if (verdict.reason === 'signed-out') redirect(SIGN_IN_PATH)
  notFound()
}
