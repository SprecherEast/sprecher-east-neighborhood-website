import type { PayloadRequest } from 'payload'

import type { Form } from '@/payload-types'
import { toStoredId } from '@/platform/payload/storedId'

import type { FormEmailSettings } from '../domain/ports'
import type { FormFieldShape } from '../domain/senderEmail'

/*
 * Contact forms' form reads on Payload (decision 0026 §3.2, #1881, #1882), inside the hook's own
 * request, so every read stays in its transaction. No `server-only` guard: `cms.ts` binds these for
 * `payload.config.ts`, which the Payload command line loads outside Next.js.
 */

/** A stored form's fields, in the area's own shape. */
const toFields = (fields: Form['fields']): FormFieldShape[] =>
  (fields ?? []).map((field) => ({
    blockType: field.blockType,
    name: 'name' in field ? field.name : null,
  }))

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
    fields: toFields(fields),
  }) satisfies FormEmailSettings

/** The email settings and fields of form `form`, or null when there is no such form. */
export async function readFormEmailSettings(
  req: PayloadRequest,
  form: string,
): Promise<FormEmailSettings | null> {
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
}

/** The fields of form `form`, as a visitor may read them, or null when there is no such form. */
export async function readFormFields(
  req: PayloadRequest,
  form: string,
): Promise<FormFieldShape[] | null> {
  const id = toStoredId(form)
  if (id === null) return null
  const found = await req.payload.findByID({
    collection: 'forms',
    id,
    depth: 0,
    select: { fields: true },
    // A form's fields are public: visitors read them to fill the form in
    overrideAccess: false,
    // An unknown form gives null here, so the field validation that follows answers with its
    // usual 400 ("this form does not exist") instead of a 404 from this lookup
    disableErrors: true,
    req,
  })
  return found ? toFields(found.fields) : null
}
