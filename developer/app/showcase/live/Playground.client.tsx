'use client'

import { type ReactNode, useState } from 'react'

import { Field } from '@/platform/ui/Field.client'
import { cn } from '@/platform/ui/cn'

import { NumberBox } from './NumberBox.client'

/** One thing a reader can change: a list of looks, a number, or something on or off */
export type Control = {
  /** Shown only while another setting has one of these values: elsewhere it would change nothing */
  when?: Readonly<Record<string, readonly unknown[]>>
} & (
  | { kind: 'choice'; label: string; options: Readonly<Record<string, string>>; start: string }
  | { kind: 'number'; label: string; min: number; max: number; start: number }
  | { kind: 'switch'; label: string; start: boolean }
)

type Settings = Readonly<Record<string, Control>>

type ValueOf<C> = C extends { kind: 'choice'; options: infer O }
  ? keyof O & string
  : C extends { kind: 'number' }
    ? number
    : boolean

type Values<S extends Settings> = { [K in keyof S]: ValueOf<S[K]> }

function ControlField({
  control,
  value,
  onChange,
}: {
  control: Control
  value: unknown
  onChange: (value: unknown) => void
}) {
  if (control.kind === 'switch') {
    return (
      <Field label={control.label} className="min-h-11 items-center">
        <Field.Switch checked={value as boolean} onCheckedChange={onChange} />
      </Field>
    )
  }
  return (
    <Field label={control.label}>
      {control.kind === 'choice' ? (
        <Field.Select
          value={value as string}
          options={Object.entries(control.options).map(([id, label]) => ({ value: id, label }))}
          onValueChange={onChange}
        />
      ) : (
        <NumberBox
          name={control.label}
          min={control.min}
          max={control.max}
          value={value as number}
          onChange={onChange}
        />
      )}
    </Field>
  )
}

/**
 * One component with a control for each thing that can change, so a reader sees every look of it on
 * the component itself. The controls are the site's own form fields, and the theme colors both.
 */
export function Playground<const S extends Settings>({
  name,
  settings,
  still = false,
  flush = false,
  children,
}: {
  /** The component's name, which says whose settings these are */
  name: string
  settings: S
  /** Out of the tab and reading order: for a header, whose `h1` would be the page's second */
  still?: boolean
  /** The component runs to the card's edges */
  flush?: boolean
  children: (values: Values<S>) => ReactNode
}) {
  const [values, setValues] = useState(
    () =>
      Object.fromEntries(
        Object.entries(settings).map(([key, { start }]) => [key, start]),
      ) as Values<S>,
  )

  const applies = ({ when = {} }: Control) =>
    Object.entries(when).every(([key, wanted]) => wanted.includes(values[key as keyof S]))

  return (
    <div className="flex grow flex-col">
      <div
        data-sample
        inert={still}
        className={cn(
          'flex min-h-28 grow justify-center overflow-hidden border-b border-border bg-background',
          !flush && 'items-center p-3',
        )}
      >
        {children(values)}
      </div>
      <div
        role="group"
        aria-label={`${name} settings`}
        className="grid grid-cols-2 items-end gap-3 border-b border-border p-3 @lg:grid-cols-4"
      >
        {Object.entries(settings)
          .filter(([, control]) => applies(control))
          .map(([key, control]) => (
            <ControlField
              key={key}
              control={control}
              value={values[key as keyof S]}
              onChange={(value) => setValues((now) => ({ ...now, [key]: value }))}
            />
          ))}
      </div>
    </div>
  )
}
