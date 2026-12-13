import 'server-only'

import type { Payload } from 'payload'

import { ACCOUNTS_COLLECTION, isFromAnotherSite, ROLES } from '@/platform/lib'
import { toItemId } from '@/platform/payload/storedId'

import type { Viewers } from '../../domain/ports'

/**
 * Who is signed in on a request to the approval page, by Payload's own check of the session
 * cookie in its headers, or null (the `Viewers` port, #1925). Only an account counts: an API key
 * or OAuth token sent as a header never signs anyone in to the consent page, because Payload's
 * strategies would give it a non-account user. A request from another site never counts
 * (`isFromAnotherSite`), so the approval is shown only on a visit from this site, whatever
 * Payload's own check accepts. The entry files read the headers; this file reads no Next.js.
 */
export const payloadViewers = (payload: Payload): Viewers => ({
  async viewerOf(headers) {
    if (isFromAnotherSite(headers)) return null
    const { user } = await payload.auth({ headers })
    if (!user || user.collection !== ACCOUNTS_COLLECTION) return null
    // An account with no role reads as a guest, as the role checks read it (`roles.ts`)
    return { id: toItemId(user.id), role: user.role || ROLES.guest }
  },
})
