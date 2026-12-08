import { describe, expect, it } from 'vitest'

import {
  asksForEmailAddress,
  type ContactField,
  isValueField,
  toContactSubmission,
  toFieldWidth,
} from './form'

describe('toFieldWidth', () => {
  it('shares a row up to half of it', () => {
    expect(toFieldWidth(50)).toBe('half')
    expect(toFieldWidth(33)).toBe('half')
  })

  it('takes the whole row above half, or with no width set', () => {
    expect(toFieldWidth(51)).toBe('full')
    expect(toFieldWidth(100)).toBe('full')
    expect(toFieldWidth(0)).toBe('full')
    expect(toFieldWidth(null)).toBe('full')
    expect(toFieldWidth(undefined)).toBe('full')
  })
})

const name: ContactField = {
  kind: 'text',
  name: 'name',
  label: 'Name',
  required: true,
  width: 'full',
  defaultValue: null,
}
const note: ContactField = { kind: 'message', message: null }

describe('isValueField', () => {
  it('tells a value field from text between the fields', () => {
    expect(isValueField(name)).toBe(true)
    expect(isValueField(note)).toBe(false)
  })
})

describe('asksForEmailAddress', () => {
  it('is true only when the form has an email field', () => {
    expect(asksForEmailAddress({ fields: [name, note] })).toBe(false)
    expect(asksForEmailAddress({ fields: [name, { ...name, kind: 'email', name: 'email' }] })).toBe(
      true,
    )
  })
})

describe('toContactSubmission', () => {
  it('holds the form and one entry per value, in order', () => {
    expect(toContactSubmission(7, { name: 'Ada', agree: true })).toEqual({
      formId: 7,
      values: [
        { field: 'name', value: 'Ada' },
        { field: 'agree', value: true },
      ],
    })
  })
})
