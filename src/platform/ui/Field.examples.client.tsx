'use client'

import { useId, useState } from 'react'

import { defineExample } from './example'
import { BAR_ASIDE_CONTROL, BAR_ASIDE_LABEL, Field } from './Field.client'
import { SegmentedControl } from './SegmentedControl'

export const Default = defineExample({
  purpose: 'A label, one control and a hint, wired together for screen readers',
  render: () => (
    <Field label="Email" hint="We only use it to sign you in.">
      <Field.Input type="email" autoComplete="off" />
    </Field>
  ),
})

export const Required = defineExample({
  purpose: 'A mark after the label, and "required" for screen readers',
  render: () => (
    <Field label="Your name" required>
      <Field.Input autoComplete="off" />
    </Field>
  ),
})

export const WithError = defineExample({
  purpose: 'What to fix, under the control, announced, with the control marked',
  render: () => (
    <Field label="Email" error="That email doesn't look right. Check for a missing @ or a typo.">
      <Field.Input type="email" autoComplete="off" />
    </Field>
  ),
})

export const HiddenLabel = defineExample({
  purpose: 'The label is for screen readers only, where the page already names the box',
  render: () => (
    <Field label="Search the site" hideLabel>
      <Field.Input type="search" placeholder="Search the site" />
    </Field>
  ),
})

/** The picker keeps no state of its own, so this holds the picked year. */
function YearAside() {
  const [selected, setSelected] = useState(1)
  const labelId = useId()
  return (
    <>
      <span id={labelId} className={BAR_ASIDE_LABEL}>
        Tax year
      </span>
      <SegmentedControl
        labelledBy={labelId}
        options={[
          { key: '2025', label: '2025' },
          { key: '2026', label: '2026' },
        ]}
        selected={selected}
        onSelect={setSelected}
        className={BAR_ASIDE_CONTROL}
      />
    </>
  )
}

export const WithChoiceBeside = defineExample({
  purpose: 'The `bar` layout with a short choice beside the box, such as a tax year',
  render: () => (
    <Field label="Home value" layout="bar" actionPlacement="inside" aside={<YearAside />}>
      <Field.Input inputMode="numeric" autoComplete="off" defaultValue="$350,000" />
    </Field>
  ),
})
