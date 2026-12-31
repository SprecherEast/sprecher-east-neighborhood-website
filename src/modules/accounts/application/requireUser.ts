import type { Role } from '@/platform/lib'

import type { Sessions } from '../domain/ports'
import type { AccessVerdict } from '../domain/types'

/**
 * Whether a page that needs an account may open (#1888): yes with the account signed in in this
 * browser, or `signed-out` for a visitor. The page turns a no into its answer
 * (`ui/admitToPage.ts`).
 */
export async function requireUser(sessions: Sessions): Promise<AccessVerdict> {
  const user = await sessions.current()
  return user ? { ok: true, user } : { ok: false, reason: 'signed-out' }
}

/**
 * Whether a page only some roles may use may open: yes when the account signed in here has one of
 * `roles`; `signed-out` for a visitor, checked first; `wrong-role` for anyone else, so the page
 * can stay hidden from them.
 */
export async function requireRole(
  sessions: Sessions,
  ...roles: [Role, ...Role[]]
): Promise<AccessVerdict> {
  const verdict = await requireUser(sessions)
  if (!verdict.ok) return verdict
  return roles.includes(verdict.user.role) ? verdict : { ok: false, reason: 'wrong-role' }
}
