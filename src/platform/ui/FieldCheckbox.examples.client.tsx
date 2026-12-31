'use client'

import { defineExample } from './example'
import { Field } from './Field.client'

export const Default = defineExample({
  purpose: 'A yes-or-no box with its label beside it',
  render: () => (
    <Field label="Email me about new events">
      <Field.Checkbox />
    </Field>
  ),
})

export const Checked = defineExample({
  purpose: 'Starts checked, with a hint under the label',
  render: () => (
    <Field label="Email me about new events" hint="You can turn this off any time.">
      <Field.Checkbox defaultChecked />
    </Field>
  ),
})

export const WithError = defineExample({
  purpose: 'A box that must be checked to go on',
  render: () => (
    <Field label="I agree to the house rules" required error="Please check this box to go on.">
      <Field.Checkbox />
    </Field>
  ),
})

export const Disabled = defineExample({
  purpose: 'Not open for changes right now',
  render: () => (
    <Field label="Email me about new events">
      <Field.Checkbox disabled />
    </Field>
  ),
})
