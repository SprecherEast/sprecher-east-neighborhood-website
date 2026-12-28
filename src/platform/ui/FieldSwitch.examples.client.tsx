'use client'

import { defineExample } from './example'
import { Field } from './Field.client'

export const Default = defineExample({
  purpose: 'An on or off choice in a form, saved with it',
  render: () => (
    <Field label="Event reminders" hint="We'll email you the day before.">
      <Field.Switch defaultChecked />
    </Field>
  ),
})

export const WithError = defineExample({
  purpose: 'A choice that needs attention, with what to do under it',
  render: () => (
    <Field label="Event reminders" error="Turn this on to get the reminder you asked for.">
      <Field.Switch />
    </Field>
  ),
})

export const Disabled = defineExample({
  purpose: 'Not open for changes right now',
  render: () => (
    <Field label="Event reminders">
      <Field.Switch disabled />
    </Field>
  ),
})
