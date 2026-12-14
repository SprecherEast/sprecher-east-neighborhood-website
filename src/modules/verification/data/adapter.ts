import { getPayload, type PayloadRequest } from 'payload'

import type { VerificationAdapter } from '../domain/ports'
import { payloadConfirmationStore } from './confirmationStore'

/*
 * The Payload adapter, as the composition roots bind it (decision 0026 §1.4 and §3.2, rule L12):
 * the one data/ file `server.ts` and `cms.ts` may import, exporting one value of the port's
 * `VerificationAdapter` type and nothing else (lint and the scan hold it to that). No `server-only`
 * guard: `cms.ts` loads it for `payload.config.ts`, which the Payload command line loads outside
 * Next.js (#1881, #1892).
 */

/**
 * The site's Payload, for the page's store. The config is imported only when the store is first
 * used, because `payload.config.ts` loads this file through `cms.ts` and must never load itself.
 */
const sitePayload = async () => getPayload({ config: (await import('@payload-config')).default })

export const verificationAdapter: VerificationAdapter<PayloadRequest> = {
  confirmations: payloadConfirmationStore(sitePayload),
  confirmationsFor: (req) => payloadConfirmationStore(async () => req.payload, req),
}
