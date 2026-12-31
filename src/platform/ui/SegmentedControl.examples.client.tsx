'use client'

import { useState } from 'react'

import { defineExample } from './example'
import { SegmentedControl } from './SegmentedControl'

const YEARS = [
  { key: '2025', label: '2025' },
  { key: '2026', label: '2026' },
]

/** The control keeps no state of its own, so the example holds which option is picked. */
function TaxYear({
  options,
  size,
}: {
  options: { key: string; label: string }[]
  size?: 'default' | 'comfortable'
}) {
  const [selected, setSelected] = useState(options.length - 1)
  return (
    <SegmentedControl
      label="Tax year"
      options={options}
      selected={selected}
      onSelect={setSelected}
      size={size}
    />
  )
}

export const Default = defineExample({
  purpose: 'Two short options joined in one control, one of them picked',
  render: () => <TaxYear options={YEARS} />,
})

export const ThreeOptions = defineExample({
  purpose: 'Three options still share one row on a phone',
  render: () => <TaxYear options={[{ key: '2024', label: '2024' }, ...YEARS]} />,
})

export const Comfortable = defineExample({
  purpose: 'Options 44 px tall below the desktop width, for a touch screen',
  render: () => <TaxYear options={YEARS} size="comfortable" />,
})
