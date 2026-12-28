'use client'

import { defineExample } from './example'
import { Field } from './Field.client'

const TOPICS = [
  { value: 'events', label: 'Events' },
  { value: 'parks', label: 'Parks' },
  { value: 'roads', label: 'Roads' },
]

export const Default = defineExample({
  purpose: 'One choice from a list, with words that say what to choose',
  render: () => (
    <Field label="Topic">
      <Field.Select options={TOPICS} placeholder="Choose a topic" />
    </Field>
  ),
})

export const Chosen = defineExample({
  purpose: 'Starts with a choice already made',
  render: () => (
    <Field label="Topic">
      <Field.Select options={TOPICS} defaultValue="parks" />
    </Field>
  ),
})

export const Disabled = defineExample({
  purpose: 'Not open for changes right now',
  render: () => (
    <Field label="Topic">
      <Field.Select options={TOPICS} defaultValue="events" disabled />
    </Field>
  ),
})
