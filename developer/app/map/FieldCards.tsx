import React, { useState } from 'react'

import { cn } from '@/platform/lib/cn'
import { Badge } from '@/platform/ui/Badge'

import type { FieldRow } from './details'
import { FIELD_KINDS, kindCounts } from './fieldKinds'
import { CHIP_TARGET } from './touch'

const tokenColour = (key: string) =>
  `var(--${FIELD_KINDS.find((k) => k.key === key)?.token ?? 'primary'})`

/** The short mark of a kind of data on a field's badge. */
const MARK: Record<string, string> = {
  text: 'Aa',
  number: '123',
  date: 'D',
  'yes-no': '✓',
  choice: '▾',
  link: '→',
  list: '[ ]',
  other: '{ }',
}

/**
 * A table's columns or a part's fields: a line of how many of each kind, a bar of the kinds in their colours with a
 * chip each that filters the cards to that kind, then a card per field (its kind's badge, its name, whether it is
 * required, what it points at or allows, and its notes); a field that points at a table opens it.
 */
export function FieldCards({
  fields,
  onSelect,
}: {
  fields: FieldRow[]
  onSelect: (part: number) => void
}) {
  const [only, setOnly] = useState<string | null>(null)
  const counts = kindCounts(fields)
  const shown = only ? fields.filter((f) => f.kind === only) : fields
  return (
    <div className="flex flex-col gap-3">
      <div aria-hidden="true" className="flex h-2 overflow-hidden rounded-full bg-muted">
        {counts.map((k) => (
          <span key={k.key} style={{ flexGrow: k.count, background: tokenColour(k.key) }} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-1.5" aria-label="Show only one kind of field">
        {counts.map((k) => (
          <li key={k.key}>
            <Badge
              variant={only === k.key ? 'current' : 'outline'}
              size="xs"
              className={CHIP_TARGET}
              onPress={() => setOnly((was) => (was === k.key ? null : k.key))}
            >
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ background: tokenColour(k.key) }}
              />
              {k.label} <span className="tabular-nums">{k.count}</span>
            </Badge>
          </li>
        ))}
      </ul>
      <ul className="flex flex-col gap-2">
        {shown.map((field) => (
          <li
            key={field.name}
            className="rounded-lg border border-l-4 border-border/60 bg-muted/30 px-3 py-2"
            style={{ borderLeftColor: tokenColour(field.kind) }}
          >
            <div className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className="mt-0.5 inline-flex h-5 min-w-7 shrink-0 items-center justify-center rounded-md px-1 font-mono text-[0.625rem] font-semibold text-background"
                style={{ background: tokenColour(field.kind) }}
              >
                {MARK[field.kind]}
              </span>
              <span className="min-w-0 flex-1 font-mono text-sm font-semibold break-all text-foreground">
                {field.name}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">{field.type}</span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              {field.required ? (
                <Badge variant="caution" size="xs">
                  required
                </Badge>
              ) : null}
              {field.target >= 0 ? (
                <Badge
                  variant="outline"
                  size="xs"
                  className={cn(CHIP_TARGET, 'font-mono text-foreground')}
                  onPress={() => onSelect(field.target)}
                >
                  {field.detail}
                </Badge>
              ) : field.detail ? (
                <span className={cn('break-words')}>{field.detail}</span>
              ) : null}
              {field.notes.map((note) => (
                <Badge key={note} variant="neutral" size="xs">
                  {note}
                </Badge>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
