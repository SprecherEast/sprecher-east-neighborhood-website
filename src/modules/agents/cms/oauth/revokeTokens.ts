import type { PayloadRequest } from 'payload'

import { REVOKING_OAUTH_FAMILY } from '@/platform/payload/hookContextKeys'

/** Whether this request is already inside a revocation, which marks each row it changes itself. */
export const isRevokingFamily = (req: PayloadRequest): boolean =>
  req.context[REVOKING_OAUTH_FAMILY] === true
