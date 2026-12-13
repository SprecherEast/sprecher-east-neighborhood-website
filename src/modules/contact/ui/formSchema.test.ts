import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import type { ContactField } from '../domain/form'
import { toDefaultValues, toFormSchema } from './formSchema'

const base = { required: false, width: 'full' } as const

const fields: ContactField[] = [
  { ...base, kind: 'text', name: 'name', label: 'Name', required: true, defaultValue: null },
  { ...base, kind: 'email', name: 'email', label: 'Email', required: true, defaultValue: null },
  { ...base, kind: 'email', name: 'altEmail', label: 'Other email', defaultValue: null },
  { ...base, kind: 'textarea', name: 'message', label: 'Message', defaultValue: 'Hi' },
  {
    ...base,
    kind: 'checkbox',
    name: 'agree',
    label: 'I agree',
    required: true,
    defaultValue: null,
  },
  { ...base, kind: 'checkbox', name: 'news', label: 'Newsletter', defaultValue: null },
  {
    ...base,
    kind: 'select',
    name: 'subject',
    label: 'Subject',
    required: true,
    placeholder: null,
    options: [{ label: 'General', value: 'general' }],
    defaultValue: null,
  },
  { kind: 'message', message: null },
]

const valid = {
  name: 'Ada',
  email: 'ada@example.com',
  altEmail: '',
  message: 'Hello',
  agree: true,
  news: false,
  subject: 'general',
}

const errorsOf = (values: Record<string, unknown>) => {
  const result = toFormSchema(fields).safeParse(values)
  return result.success ? {} : z.flattenError(result.error).fieldErrors
}

describe('toFormSchema', () => {
  it('accepts a complete submission and keeps only the form’s fields', () => {
    const result = toFormSchema(fields).safeParse({ ...valid, extra: 'x' })

    expect(result.success && result.data).toEqual(valid)
  })

  it('asks for each required field, including a whitespace-only one', () => {
    expect(errorsOf({ ...valid, name: '  ', subject: '', agree: false })).toEqual({
      name: ['This field is required'],
      subject: ['Choose an option'],
      agree: ['Tick this box to continue'],
    })
  })

  it('checks an email address only when one is given', () => {
    expect(errorsOf({ ...valid, email: 'ada', altEmail: 'not an email' })).toEqual({
      email: ['Enter an email address, like name@example.com'],
      altEmail: ['Enter an email address, like name@example.com'],
    })
    expect(errorsOf({ ...valid, altEmail: '' })).toEqual({})
  })

  it('trims what visitors type', () => {
    const result = toFormSchema(fields).safeParse({ ...valid, name: '  Ada ' })

    expect(result.success && result.data.name).toBe('Ada')
  })
})

describe('toDefaultValues', () => {
  it('starts checkboxes unticked and selects empty, and text fields only with a set default', () => {
    // A text field left out keeps what was typed or autofilled before the page loaded
    expect(toDefaultValues(fields)).toEqual({
      message: 'Hi',
      agree: false,
      news: false,
      subject: '',
    })
  })

  it('starts a number field with its default as text, and a state or country list empty', () => {
    expect(
      toDefaultValues([
        { ...base, kind: 'number', name: 'age', label: 'Age', defaultValue: 30 },
        { ...base, kind: 'state', name: 'state', label: 'State' },
        { ...base, kind: 'country', name: 'country', label: 'Country' },
      ]),
    ).toEqual({ age: '30', state: '', country: '' })
  })
})
