'use client'

import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/platform/ui/Button'
import { Field } from '@/platform/ui/Field.client'
import { cn } from '@/platform/ui/cn'

/** The nearest whole number the setting allows: every one counts things or lines */
const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(value)))

/**
 * A number with a button on each side, inside a `Field`. The box is the browser's own number field, so
 * the arrow keys work in it; its tiny arrows are hidden, as the two buttons are easier to press. A
 * button at a limit stays focusable, as in `PeriodNav`, so a key press that reaches it keeps the focus.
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
  // What is being typed: kept as it is until the reader leaves the box, so it can be emptied first
  const [typed, setTyped] = useState<string | null>(null)
  const type = (text: string) => {
    setTyped(text)
    const number = Number(text)
    if (text !== '' && number === clamp(number, min, max)) onChange(number)
  }
  const leave = () => {
    if (typed) onChange(clamp(Number(typed), min, max))
    setTyped(null)
  }
  const step = (by: number, label: string, icon: React.ReactNode) => {
    const next = clamp(value + by, min, max)
    const stopped = next === value
    return (
      <Button
        variant="ghost"
        size="icon"
        className={cn('shrink-0 border border-input', stopped && 'cursor-not-allowed opacity-60')}
        aria-label={label}
        aria-disabled={stopped || undefined}
        onClick={stopped ? undefined : () => onChange(next)}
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
        value={typed ?? value}
        className="min-w-0 [appearance:textfield] px-1 text-center [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        onFocus={(event) => event.target.select()}
        onChange={(event) => type(event.target.value)}
        onBlur={leave}
      />
      {step(1, `More: ${name}`, <Plus aria-hidden="true" />)}
    </div>
  )
}
