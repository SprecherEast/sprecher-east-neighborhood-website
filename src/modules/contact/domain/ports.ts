import type { ItemId } from '@/platform/lib'

import type { ContactFormBlock } from './form'
import type { FormEmailSetting } from './formEmails'
import type { FormFieldShape } from './senderEmail'

/**
 * What Contact forms needs from its storage, bound in the entry files (decision 0026 §1.4 and
 * §3.2). `Stored` is the stored page block, the adapter's own shape: the core only ever sees the
 * translated `ContactFormBlock`, or null when the block has no form to show. `Request` is the CMS
 * request a hook runs in, which only the adapter reads.
 */
export type ContactAdapter<Stored, Request> = {
  toFormBlock(block: Stored): ContactFormBlock | null
  /** The flows a hook asks of the core, inside the hook's own request (its transaction). */
  flowsFor(request: Request): ContactFlows
}

/** One form's email settings, in the order the form lists them, and its fields. */
export type FormEmailSettings = {
  emails: FormEmailSetting[]
  fields: FormFieldShape[]
}

/**
 * What Contact forms' CMS hooks ask of the core, in the area's own words (decision 0026 §3.2, the
 * owner's decision of 2026-12-12 on #1809): a hook knows only this port, and `cms.ts`, the CMS's
 * composition root, binds it to the adapter for each request.
 */
export type ContactFlows = {
  /** The email settings and fields of form `form`, or null when there is no such form. */
  formEmailSettings(form: ItemId): Promise<FormEmailSettings | null>
}
