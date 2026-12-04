'use client'

import { cn } from '@/platform/lib/cn'
import * as SwitchPrimitive from '@radix-ui/react-switch'
import type { ComponentProps, CSSProperties, ReactNode } from 'react'

import { TOUCH_TARGET } from './touchTarget'

export type SwitchControlProps = Omit<
  ComponentProps<typeof SwitchPrimitive.Root>,
  | 'asChild'
  | 'children'
  | 'checked'
  | 'defaultChecked'
  | 'onCheckedChange'
  | 'disabled'
  | 'name'
  | 'value'
> & {
  /** On or off, when the caller holds the value; pair it with `onCheckedChange` */
  checked?: boolean
  /** On or off to start with, when the switch keeps its own value */
  defaultChecked?: boolean
  /** Called with the new value each time the switch is turned */
  onCheckedChange?: (checked: boolean) => void
  /** Greys the switch out and stops it taking a press or a key */
  disabled?: boolean
  /** The name the value is sent under in a form */
  name?: string
  /** What a form receives when the switch is on (`on` when left out) */
  value?: string
  /** `compact` is a 28 x 16 px track for a dense panel; its tap area is still 44 px. `default` otherwise */
  size?: 'default' | 'compact'
  /**
   * The colour of the track while on (any CSS colour), for a switch that stands for a colour drawn elsewhere, such as
   * a line on a chart; the thumb is then white. Without it the track is the theme's fill.
   */
  colour?: string
}

/**
 * The track and thumb alone, for a `Field` (`Field.Switch`) that supplies the label. A native
 * button with the switch role (Radix), so Space and Enter work and a screen reader hears "on" or
 * "off". The track is 44 x 24 px; `TOUCH_TARGET` makes the tap area 44 px tall (WCAG 2.5.8). The thumb
 * slides the other way in a right-to-left page, and neither moves under reduced motion.
 */
export function SwitchControl({
  className,
  size = 'default',
  colour,
  style,
  ...rest
}: SwitchControlProps) {
  const compact = size === 'compact'
  return (
    <SwitchPrimitive.Root
      {...rest}
      style={colour ? ({ ...style, '--switch-on': colour } as CSSProperties) : style}
      className={cn(
        TOUCH_TARGET,
        'inline-flex shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed motion-reduce:transition-none',
        compact
          ? 'h-4 w-7 bg-foreground/12 p-0.5 disabled:opacity-[0.38]'
          : 'h-6 w-11 border border-input bg-muted p-px disabled:opacity-60 aria-invalid:border-destructive-strong',
        colour
          ? 'data-[state=checked]:bg-(--switch-on)'
          : 'data-[state=checked]:border-primary-fill data-[state=checked]:bg-primary-fill',
        colour && !compact && 'data-[state=checked]:border-(--switch-on)',
        className,
      )}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          'pointer-events-none block rounded-full shadow-sm transition-transform duration-200 motion-reduce:transition-none rtl:data-[state=checked]:-translate-x-5',
          compact
            ? 'size-3 bg-muted-foreground data-[state=checked]:translate-x-3 rtl:data-[state=checked]:-translate-x-3'
            : 'size-5 bg-muted-foreground data-[state=checked]:translate-x-5',
          colour
            ? 'data-[state=checked]:bg-on-image data-[state=checked]:ring-1 data-[state=checked]:ring-scrim/45'
            : 'data-[state=checked]:bg-primary-foreground',
        )}
      />
    </SwitchPrimitive.Root>
  )
}

export type SwitchProps = SwitchControlProps & {
  /** What the switch turns on or off, in words; it is the switch's name for screen readers */
  label: ReactNode
  /** Keeps the label for screen readers only, where the context names the switch visually */
  hideLabel?: boolean
}

/**
 * An on or off switch with its label beside it; pressing the label works too. For a setting that
 * takes effect at once (a light or dark choice). A choice saved with a form goes in a `Field`
 * (`Field.Switch`), which adds a hint and an error. Controlled (`checked`, `onCheckedChange`) or
 * left to itself (`defaultChecked`); `name` and `value` take part in a form.
 */
export function Switch({ label, hideLabel = false, className, ...control }: SwitchProps) {
  return (
    <label
      className={cn(
        'inline-flex min-w-0 items-center gap-3 text-sm font-medium text-foreground has-[button:disabled]:cursor-not-allowed has-[button:disabled]:text-muted-foreground',
        className,
      )}
    >
      <SwitchControl {...control} />
      <span className={cn(hideLabel && 'sr-only')}>{label}</span>
    </label>
  )
}
