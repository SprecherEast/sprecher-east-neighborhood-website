'use client'

import { useState } from 'react'

import { defineExample } from './example'
import { Field } from './Field.client'

/** The box's text is held by its caller, so the example holds it. */
function HomeValue({ start, hint }: { start: string; hint?: string }) {
  const [value, setValue] = useState(start)
  return (
    <Field label="Home value" hint={hint}>
      <Field.Money value={value} onValueChange={setValue} placeholder="$0" />
    </Field>
  )
}

export const Default = defineExample({
  purpose: 'Whole dollars, grouped with commas as you type',
  render: () => <HomeValue start="$350,000" />,
})

export const Empty = defineExample({
  purpose: 'Before anything is typed; a phone shows the number keys',
  render: () => <HomeValue start="" hint="Cents are dropped." />,
})
