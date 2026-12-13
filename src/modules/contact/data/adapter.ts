import type { PayloadRequest } from 'payload'

import type { FormBlock } from '@/payload-types'

import type { ContactAdapter } from '../domain/ports'
import { toContactFormBlock } from './formBlock'
import { formEmailSenderFor, submissionStoreFor } from './submissions'

/*
 * The Payload adapter, as the composition roots bind it (decision 0026 §1.4 and §3.2, rule L12):
 * the one data/ file `server.ts` and `cms.ts` may import, exporting one value of the port's
 * `ContactAdapter` type and nothing else. No `server-only` guard: `cms.ts` loads it for
 * `payload.config.ts`, which the Payload command line loads outside Next.js.
 */
export const contactAdapter: ContactAdapter<FormBlock, PayloadRequest> = {
  toFormBlock: toContactFormBlock,
  submissionsFor: submissionStoreFor,
  formEmailSenderFor,
}
