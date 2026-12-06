import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Badge } from '@/platform/ui/Badge'
import { Button } from '@/platform/ui/Button'
import { Text } from '@/platform/ui/Text'

import type { Glance, Item, Stat } from './details'
import type { HubItem } from './detailsHubs'
import { kindByKey } from './kinds'
import { partHover, type HoverPart } from './partHover'
import { GlowDot, tokenColour } from './Swatches'
import { CHIP_TARGET, COARSE_TARGET, HEADING } from './touch'

/** A section of the details: a small capitals heading with its count, and an anchor the stat tiles jump to. */
export function Section({
  id,
  title,
  count,
  children,
}: {
  id?: string
  title: string
  count?: number
  children: React.ReactNode
}) {
  return (
    <section id={id ? `details-${id}` : undefined} aria-label={title} className="scroll-mt-4">
      <Text variant="label" as="h3" className={HEADING}>
        {title}
        {count !== undefined ? (
          <span className="ml-1.5 text-muted-foreground tabular-nums">{count}</span>
        ) : null}
      </Text>
      <div className="mt-2">{children}</div>
    </section>
  )
}

/** "At a glance": label and value rows; a code value in a monospace chip, an area as a chip that opens it. */
export function GlanceRows({
  rows,
  onSelect,
}: {
  rows: Glance[]
  onSelect: (part: number) => void
}) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1.5 text-sm">
      {rows.map((row) => (
        <React.Fragment key={row.label}>
          <dt className="text-muted-foreground">{row.label}</dt>
          <dd className="min-w-0 break-words text-foreground">
            {row.part !== undefined ? (
              <Badge
                variant="outline"
                size="xs"
                className={CHIP_TARGET}
                onPress={() => onSelect(row.part as number)}
              >
                {row.value}
              </Badge>
            ) : row.mono ? (
              <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs break-all">
                {row.value}
              </code>
            ) : (
              row.value
            )}
          </dd>
        </React.Fragment>
      ))}
    </dl>
  )
}

/** The stat tiles: a number and its word; a click jumps to the section it counts; a warning count is tinted. */
export function StatTiles({ stats }: { stats: Stat[] }) {
  return (
    <ul className="grid grid-cols-4 gap-2">
      {stats.map((stat) => {
        const look = cn(
          'flex h-auto w-full flex-col items-center gap-0 rounded-[10px] border p-2 text-center',
          stat.warn ? 'border-warning/50 bg-warning/10' : 'border-border/70 bg-muted/40',
        )
        const body = (
          <>
            <span
              className={cn(
                'text-[17px] font-bold tabular-nums',
                stat.warn ? 'text-warning-strong' : 'text-foreground',
              )}
            >
              {stat.value}
            </span>
            <span className="text-[10.5px] text-muted-foreground">
              {stat.value === 1 ? stat.label.replace(/s$/, '') : stat.label}
            </span>
          </>
        )
        return (
          <li key={stat.label}>
            {stat.section ? (
              <Button
                variant="ghost"
                className={cn(look, COARSE_TARGET)}
                onClick={() =>
                  document
                    .getElementById(`details-${stat.section}`)
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
              >
                {body}
              </Button>
            ) : (
              <div className={look}>{body}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** A row of a details list: a pressable line, its dot, its name and a note on the right. */
export const ROW = cn(
  'h-auto min-h-8 w-full justify-start gap-2 rounded-lg px-2 py-[5px] text-left font-normal hover:bg-primary/10',
  COARSE_TARGET,
)

/** A list of parts: the kind's dot, the name, its area (or count) on the right; a click focuses it. */
export function ItemList({
  items,
  onSelect,
  onHover,
  limit = 12,
}: {
  items: Item[]
  onSelect: (part: number) => void
  /** Lights the part under the pointer on the map */
  onHover?: HoverPart
  limit?: number
}) {
  const [all, setAll] = React.useState(false)
  const shown = all ? items : items.slice(0, limit)
  return (
    <ul className="-mx-2 flex flex-col">
      {shown.map((item) => (
        <li key={`${item.part}|${item.side}`} {...partHover(onHover, item.part)}>
          <Button variant="ghost" size="sm" className={ROW} onClick={() => onSelect(item.part)}>
            <GlowDot colour={tokenColour(kindByKey(item.kind).token)} />
            <span className="min-w-0 flex-1 truncate font-medium text-foreground">{item.name}</span>
            <span className="max-w-[45%] shrink-0 truncate text-[11px] text-muted-foreground">
              {item.count !== undefined
                ? `${item.count} link${item.count === 1 ? '' : 's'}`
                : item.side}
            </span>
          </Button>
        </li>
      ))}
      {items.length > shown.length ? (
        <li>
          <Button variant="ghost" size="sm" className={COARSE_TARGET} onClick={() => setAll(true)}>
            +{items.length - shown.length} more
          </Button>
        </li>
      ) : null}
    </ul>
  )
}

/** A list of domains or areas: their colour, the name, a count on the right; a click opens it. */
export function HubList({
  items,
  colours,
  onOpen,
}: {
  items: HubItem[]
  colours: readonly string[]
  onOpen: (id: string) => void
}) {
  return (
    <ul className="-mx-2 flex flex-col">
      {items.map((item) => (
        <li key={item.id}>
          <Button variant="ghost" size="sm" className={ROW} onClick={() => onOpen(item.id)}>
            <GlowDot colour={colours[item.tone] ?? 'var(--primary)'} />
            <span className="min-w-0 flex-1 truncate font-medium text-foreground">{item.name}</span>
            <span className="shrink-0 text-[11px] text-muted-foreground">{item.side}</span>
          </Button>
        </li>
      ))}
    </ul>
  )
}

/** Chips that open a part: the tables or the endpoints a part works with (code in monospace). */
export function PartChips({
  items,
  onSelect,
  onHover,
  mono,
}: {
  items: Item[]
  onSelect: (part: number) => void
  /** Lights the part under the pointer on the map */
  onHover?: HoverPart
  mono?: boolean
}) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <li key={item.part} {...partHover(onHover, item.part)}>
          <Badge
            variant="outline"
            size="xs"
            onPress={() => onSelect(item.part)}
            className={cn(CHIP_TARGET, 'text-foreground', mono && 'font-mono')}
          >
            {item.name}
          </Badge>
        </li>
      ))}
    </ul>
  )
}

/** The watch-outs, as cards with a warning edge, behind a summary that opens them. */
export function WatchOuts({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((text) => (
        <li
          key={text}
          className="rounded-lg border border-l-4 border-border/60 border-l-warning bg-muted/30 px-3 py-2 text-sm text-foreground"
        >
          {text}
        </li>
      ))}
    </ul>
  )
}
