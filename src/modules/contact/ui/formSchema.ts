import { z } from 'zod'

import { type ContactField, type ContactValueField, isValueField } from '../domain/form'

const REQUIRED = 'This field is required'
const CHOOSE = 'Choose an option'
const TICK = 'Tick this box to continue'
const EMAIL = 'Enter an email address, like name@example.com'
/** The check the email field has always made: text, an @, more text, and no spaces */
const EMAIL_PATTERN = /^\S[^\s@]*@\S+$/

type ChoiceField = Extract<ContactValueField, { kind: 'select' | 'state' | 'country' }>

/** Fields drawn as a select, through a Controller rather than a registered input */
export const isChoiceField = (field: ContactValueField): field is ChoiceField =>
  field.kind === 'select' || field.kind === 'state' || field.kind === 'country'

function toFieldSchema(field: ContactValueField): z.ZodType {
  if (field.kind === 'checkbox') {
    return field.required ? z.boolean().refine((ticked) => ticked, TICK) : z.boolean()
  }
  const text = z.string().trim()
  const choice = isChoiceField(field)
  const filled = field.required ? text.min(1, choice ? CHOOSE : REQUIRED) : text
  if (field.kind !== 'email') return filled
  return filled.refine((value) => value === '' || EMAIL_PATTERN.test(value), EMAIL)
}

/**
 * The Zod schema for a form built in the CMS: one entry per value field, checked the way the
 * fields always were (required, and the email pattern). Values are trimmed; anything that isn't
 * one of the form's fields is dropped.
 */
export function toFormSchema(fields: readonly ContactField[]) {
  const shape: Record<string, z.ZodType> = {}
  for (const field of fields) {
    if (isValueField(field)) shape[field.name] = toFieldSchema(field)
  }
  return z.object(shape)
}

/**
 * Starting values: checkboxes start unticked and selects empty, unless the form gives them a
 * default. A text field gets one only when the form sets it: with none, its input keeps what the
 * visitor typed or the browser autofilled before the page loaded.
 */
export function toDefaultValues(fields: readonly ContactField[]) {
  const values: Record<string, string | boolean> = {}
  for (const field of fields) {
    if (!isValueField(field)) continue
    if (field.kind === 'checkbox') {
      values[field.name] = field.defaultValue ?? false
    } else if (isChoiceField(field)) {
      // Only a select stores a default; the state and country lists start empty
      values[field.name] = (field.kind === 'select' ? field.defaultValue : null) ?? ''
    } else if (field.defaultValue !== undefined && field.defaultValue !== null) {
      // A number field's default is a number; its input holds text
      values[field.name] = String(field.defaultValue)
    }
  }
  return values
}
