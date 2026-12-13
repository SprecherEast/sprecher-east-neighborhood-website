import 'server-only'

import configPromise from '@payload-config'
import { getPayload } from 'payload'

import type { VerificationAdapter } from '../domain/ports'
import { payloadConfirmationStore } from './confirmationStore'

/*
 * The Payload adapter, as the composition root binds it (decision 0026 §1.4 and §3.2, rule L12):
 * the one data/ file `server.ts` may import, exporting one value of the port's `VerificationAdapter`
 * type and nothing else (lint and the scan hold it to that).
 */
export const verificationAdapter: VerificationAdapter = {
  confirmations: payloadConfirmationStore(() => getPayload({ config: configPromise })),
}
