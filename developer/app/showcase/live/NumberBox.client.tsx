'use client'

import { Minus, Plus } from 'lucide-react'

import { Button } from '@/platform/ui/Button'
import { Field } from '@/platform/ui/Field.client'

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/**
 * A number with a button on each side, inside a `Field`. The box is the browser's own number field, so
 * the arrow keys work in it; its tiny arrows are hidden, as the two buttons are easier to press.
 */
export function NumberBox({
  name,
  min,
  max,
  value,
  onChange,
}: {
  /** What the number counts, for the buttons' names */
  name: string
  min: number
  max: number
  value: number
  onChange: (value: number) => void
}) {
  const step = (by: number, label: string, icon: React.ReactNode) => {
    const next = clamp(value + by, min, max)
    return (
      <Button
        variant="ghost"
        size="icon"
        className="shrink-0 border border-input"
        aria-label={label}
        disabled={next === value}
        onClick={() => onChange(next)}
      >
        {icon}
      </Button>
    )
  }
  return (
    <div className="flex items-stretch gap-1">
      {step(-1, `Fewer: ${name}`, <Minus aria-hidden="true" />)}
      <Field.Input
        type="number"
        min={min}
        max={max}
        value={value}
        className="min-w-0 [appearance:textfield] px-1 text-center [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        onFocus={(event) => event.target.select()}
        onChange={(event) => onChange(clamp(event.target.valueAsNumber || min, min, max))}
      />
      {step(1, `More: ${name}`, <Plus aria-hidden="true" />)}
    </div>
  )
}
