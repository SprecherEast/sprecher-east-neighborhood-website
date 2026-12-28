'use client'

import { Search } from 'lucide-react'

import { defineExample } from './example'
import { Field } from './Field.client'
import type { FieldInputProps } from './FieldInput.client'

// A `Record` over the kinds: one added to `Field.Input` fails the type-check until it has a label
const LABELS: Record<NonNullable<FieldInputProps['type']>, string> = {
  text: 'Street',
  email: 'Email',
  number: 'How many are coming?',
  password: 'Password',
  search: 'Search the site',
}

export const Default = defineExample({
  purpose: 'One line of text',
  render: () => (
    <Field label="Street">
      <Field.Input autoComplete="off" />
    </Field>
  ),
})

export const Kinds = defineExample({
  purpose: 'The kind picks the phone keyboard and what the browser can check',
  settings: {
    type: {
      kind: 'choice',
      options: ['text', 'email', 'number', 'password', 'search'],
      default: 'email',
    },
  },
  render: ({ type }) => (
    <Field label={LABELS[type]}>
      <Field.Input type={type} autoComplete="off" />
    </Field>
  ),
})

export const SearchBox = defineExample({
  purpose: 'The large size with an icon inside, for a search box',
  render: () => (
    <Field label="Search the site" hideLabel>
      <Field.Input
        type="search"
        size="lg"
        leadingIcon={<Search aria-hidden="true" />}
        placeholder="Search the site"
      />
    </Field>
  ),
})

export const Disabled = defineExample({
  purpose: 'Not open for changes right now',
  render: () => (
    <Field label="Email">
      <Field.Input disabled defaultValue="neighbor@example.com" />
    </Field>
  ),
})
