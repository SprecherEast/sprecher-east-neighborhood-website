import type { PayloadRequest } from 'payload'

import type { Form } from '@/payload-types'
import { toStoredId } from '@/platform/payload/storedId'

import type { ContactFlows, FormEmailSettings } from '../domain/ports'

/*
 * Contact forms' flows on Payload (decision 0026 §3.2, #1881): what the hooks ask of the core,
 * answered inside the hook's own request, so every read and write stays in its transaction. No
 * `server-only` guard: `cms.ts` binds these for `payload.config.ts`, which the Payload command line
 * loads outside Next.js.
 */

/** A stored form's email settings and fields, in the area's own shapes. */
const toFormEmailSettings = ({ emails, fields }: Pick<Form, 'emails' | 'fields'>) =>
  ({
    emails: (emails ?? []).map(({ emailTo, cc, bcc, replyTo, emailFrom }) => ({
      emailTo,
      cc,
      bcc,
      replyTo,
      emailFrom,
    })),
    fields: (fields ?? []).map((field) => ({
      blockType: field.blockType,
      name: 'name' in field ? field.name : null,
    })),
  }) satisfies FormEmailSettings

/** The flows of one request. */
export const contactFlowsFor = (req: PayloadRequest): ContactFlows => ({
  async formEmailSettings(form) {
    const id = toStoredId(form)
    if (id === null) return null
    const found = await req.payload.findByID({
      collection: 'forms',
      id,
      depth: 0,
      // The email settings are staff-only; the server reads them for any submission
      overrideAccess: true,
      disableErrors: true,
      req,
    })
    return found ? toFormEmailSettings(found) : null
  },
})
