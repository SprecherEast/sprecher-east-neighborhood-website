import { isStaffRole } from '@/platform/lib'

import type { Sessions } from '../domain/ports'
import type { AccountSummary } from '../domain/types'

/** The header's view of the signed-in account (its name, and whether it's staff), or null. */
export async function getAccountSummary(sessions: Sessions): Promise<AccountSummary | null> {
  const user = await sessions.current()
  return user ? { name: user.name, staff: isStaffRole(user.role) } : null
}
