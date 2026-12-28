'use client'

import { defineExample } from './example'
import { Field } from './Field.client'

export const Default = defineExample({
  purpose: 'A few lines of text; drag the corner for more room',
  render: () => (
    <Field label="Your note">
      <Field.TextArea rows={2} />
    </Field>
  ),
})

export const AutoGrow = defineExample({
  purpose: 'Grows with what you type, up to a cap, in browsers that support it',
  render: () => (
    <Field label="What did you see?" hint="A few sentences is plenty.">
      <Field.TextArea autoGrow />
    </Field>
  ),
})
