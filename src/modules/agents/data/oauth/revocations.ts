import type { Payload, PayloadRequest, Where } from 'payload'

import { REVOKING_OAUTH_FAMILY } from '@/platform/payload/hookContextKeys'
import { toStoredId } from '@/platform/payload/storedId'

import { OAUTH_TOKENS } from '../../domain/oauth/constants'
import type { CredentialRevocations, RevokedTogether } from '../../domain/ports'

/** The rows `which` names, or `null` when its client is no stored one, so nothing is touched. */
function rowsOf(which: RevokedTogether): Where | null {
  if ('family' in which) return { family: { equals: which.family } }
  const client = toStoredId(which.clientRecord)
  return client === null ? null : { client: { equals: client } }
}

/**
 * What an admin's change does to a client's credentials (part of the `CredentialStore` port,
 * #1936), through Payload's own update and delete, so the tokens collection's hooks see each row,
 * and inside `req` when a hook asks (its transaction). The update always carries the flag the token
 * hook looks for, so one revocation never starts another. The sign-in ends a replayed family with
 * `endFamily`, one statement of its own (`credentials.ts`): Payload's update finds the rows and
 * then changes them one by one, which would leave a window for a token saved in between.
 */
export const payloadRevocations = (
  payload: Payload,
  req?: PayloadRequest,
): CredentialRevocations => ({
  async revokeUnrevoked(which, at) {
    const rows = rowsOf(which)
    if (rows === null) return
    await payload.update({
      collection: OAUTH_TOKENS,
      where: { ...rows, revokedAt: { exists: false } },
      data: { revokedAt: at.toISOString() },
      overrideAccess: true,
      req,
      context: { [REVOKING_OAUTH_FAMILY]: true },
    })
  },

  async deleteAllOfClient(clientRecord) {
    const rows = rowsOf({ clientRecord })
    if (rows === null) return
    await payload.delete({ collection: OAUTH_TOKENS, where: rows, overrideAccess: true, req })
  },
})
