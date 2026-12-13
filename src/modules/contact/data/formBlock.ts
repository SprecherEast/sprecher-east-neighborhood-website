import 'server-only'

import type { Form, FormBlock } from '@/payload-types'
import { toRichTextValue } from '@/platform/payload/richTextValue'

import {
  type ContactConfirmation,
  type ContactField,
  type ContactForm,
  type ContactFormBlock,
  toFieldWidth,
} from '../domain/form'

/*
 * The anticorruption layer between the form-builder plugin and Contact forms (decision 0026 §3.1
 * item 16): the stored page block and its form become the domain's `ContactFormBlock`. A thin
 * translator, as in the Events pilot: fields that match pass through, rich text becomes the
 * shared opaque `RichTextValue`, and the form's email settings never leave this file.
 */

type StoredField = NonNullable<Form['fields']>[number]

/** One stored field as the site draws it, or null for a kind the site doesn't offer */
function toContactField(field: StoredField): ContactField | null {
  if (field.blockType === 'message') {
    return { kind: 'message', message: toRichTextValue(field.message) }
  }
  const base = {
    name: field.name,
    label: field.label || field.name,
    required: field.required ?? false,
    width: toFieldWidth(field.width),
  }
  switch (field.blockType) {
    case 'text':
    case 'email':
    case 'textarea':
      return { ...base, kind: field.blockType, defaultValue: defaultText(field) }
    case 'number':
      return { ...base, kind: 'number', defaultValue: field.defaultValue ?? null }
    case 'checkbox':
      return { ...base, kind: 'checkbox', defaultValue: field.defaultValue ?? null }
    case 'select':
      return {
        ...base,
        kind: 'select',
        options: (field.options ?? []).map(({ label, value }) => ({ label, value })),
        placeholder: field.placeholder || null,
        defaultValue: field.defaultValue ?? null,
      }
    case 'state':
    case 'country':
      return { ...base, kind: field.blockType }
    default:
      // The plugin's radio, date and upload fields aren't offered on this site
      return null
  }
}

/** The email field stores no default; the text fields may */
const defaultText = (field: Extract<StoredField, { blockType: 'text' | 'email' | 'textarea' }>) =>
  'defaultValue' in field ? (field.defaultValue ?? null) : null

/** What the visitor sees once the form is sent: thanks needs its text, a redirect its address */
function toConfirmation(form: Form): ContactConfirmation {
  if (form.confirmationType === 'message' && form.confirmationMessage) {
    return { kind: 'message', message: toRichTextValue(form.confirmationMessage) }
  }
  if (form.confirmationType === 'redirect' && form.redirect?.url) {
    return { kind: 'redirect', url: form.redirect.url }
  }
  return { kind: 'none' }
}

function toContactForm(form: Form): ContactForm {
  return {
    id: form.id,
    title: form.title,
    fields: (form.fields ?? []).flatMap((field) => toContactField(field) ?? []),
    submitLabel: form.submitButtonLabel || null,
    confirmation: toConfirmation(form),
  }
}

/**
 * The stored form block as the site draws it, or null when its form isn't loaded (only its id
 * came back), so the page shows no form rather than one that can't be sent.
 */
export function toContactFormBlock(block: FormBlock): ContactFormBlock | null {
  if (typeof block.form !== 'object' || block.form === null) return null
  return {
    form: toContactForm(block.form),
    intro: block.enableIntro ? toRichTextValue(block.introContent) : null,
  }
}
