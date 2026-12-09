import type { RichTextValue } from '@/platform/lib/content'

/*
 * A contact form as the site draws it, in our own words (decision 0026, the context map's
 * "Contact forms ↔ form-builder plugin" row, and §3.1 item 16). The form builder stores and edits
 * forms; the Payload adapter (`data/formBlock.ts`) turns its records into these types, so the
 * screens and the core depend on no plugin or editor type.
 */

/** How much of a row a field takes: half shares a row from 640 px, full takes it all */
export type ContactFieldWidth = 'half' | 'full'

/** The part every value field has */
type ValueFieldBase = {
  /** The key its value is sent under */
  name: string
  /** What the visitor reads above the field; the name when the form gives none */
  label: string
  required: boolean
  width: ContactFieldWidth
}

/** A field the visitor types into, picks from or ticks */
export type ContactValueField =
  | (ValueFieldBase & { kind: 'text' | 'email' | 'textarea'; defaultValue: string | null })
  | (ValueFieldBase & { kind: 'number'; defaultValue: number | null })
  | (ValueFieldBase & { kind: 'checkbox'; defaultValue: boolean | null })
  | (ValueFieldBase & {
      kind: 'select'
      options: readonly { label: string; value: string }[]
      placeholder: string | null
      defaultValue: string | null
    })
  | (ValueFieldBase & { kind: 'state' | 'country' })

/** Text between the fields, written in the CMS */
export type ContactMessageField = { kind: 'message'; message: RichTextValue | null }

/** One field of a contact form, in the order the form lists them */
export type ContactField = ContactValueField | ContactMessageField

/** What the visitor sees once the form is sent */
export type ContactConfirmation =
  { kind: 'message'; message: RichTextValue } | { kind: 'redirect'; url: string } | { kind: 'none' }

/** A form built in the CMS, with only what the site reads (never its email settings) */
export interface ContactForm {
  id: number
  title: string
  fields: readonly ContactField[]
  /** The button's words; the screen says "Send" when the form gives none */
  submitLabel: string | null
  confirmation: ContactConfirmation
}

/** The page block that shows a form, with its optional intro */
export interface ContactFormBlock {
  form: ContactForm
  /** Shown above the form until it is sent; null when the block has none or turns it off */
  intro: RichTextValue | null
}

/** One value the visitor sent, under its field's name */
export type SubmittedValue = { field: string; value: unknown }

/** What one submission holds: the form it answers and the values of that form's fields */
export interface ContactSubmission {
  formId: ContactForm['id']
  values: readonly SubmittedValue[]
}

/** The most of a row, in percent, a field may take and still share it (`half`) */
const HALF_ROW_PERCENT = 50

/** A field's stored width (a percentage of the row) as the site draws it */
export const toFieldWidth = (percent: number | null | undefined): ContactFieldWidth =>
  percent && percent <= HALF_ROW_PERCENT ? 'half' : 'full'

/** Whether a field holds a value (everything but text between the fields) */
export const isValueField = (field: ContactField): field is ContactValueField =>
  field.kind !== 'message'

/** Whether the form asks for an email address, so its message waits for the sender's click */
export const asksForEmailAddress = (form: Pick<ContactForm, 'fields'>): boolean =>
  form.fields.some((field) => field.kind === 'email')

/** A submission of `form`'s values, one entry per field, in the order they were given */
export const toContactSubmission = (
  formId: ContactForm['id'],
  values: Readonly<Record<string, unknown>>,
): ContactSubmission => ({
  formId,
  values: Object.entries(values).map(([field, value]) => ({ field, value })),
})
