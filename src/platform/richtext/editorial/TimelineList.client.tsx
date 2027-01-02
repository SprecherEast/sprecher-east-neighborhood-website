'use client'

import { ArrowRight, Ban, CalendarDays, Check, CircleDashed, Clock, History, X } from 'lucide-react'
import React from 'react'

import { cn } from '@/platform/ui/cn'
import { Badge, type BadgeProps } from '@/platform/ui/Badge'
import { Link } from '@/platform/ui/Link'
import { useSiteDay } from '@/platform/ui/siteDay.client'

import type { TimelineEntry, TimelineProps } from './timeline'
import { marksOn, type TimelineMark } from './timelineMarks'
import { TIMELINE_STATUS_LABELS } from './timelineStatus'

/**
 * The milestones as the browser keeps them up to date (#2291): `builtOn` is the day the server wrote the
 * page and `timeZone` the site's own, so a page kept from yesterday shows today's marks once it is open.
 */
export function TimelineList({
  entries,
  builtOn,
  timeZone,
  className,
}: TimelineProps & { builtOn: string; timeZone: string; className?: string }) {
  const marks = marksOn(entries, useSiteDay(builtOn, timeZone))
  return (
    // `role="list"`: Safari drops list semantics from a list without bullets
    <ol role="list" className={cn('not-prose my-8 w-full', className)}>
      {entries.map((entry, index) => (
        <TimelineItem
          key={`${index}-${entry.title}`}
          entry={entry}
          mark={marks[index]}
          // The line runs down to the next milestone: solid when that one's day has come
          lineToNext={index < entries.length - 1 ? lineStyle(marks[index + 1]) : null}
        />
      ))}
    </ol>
  )
}

type LineStyle = 'reached' | 'ahead'

const REACHED = new Set<TimelineMark>(['done', 'past', 'begun'])

const lineStyle = (nextMark: TimelineMark): LineStyle =>
  REACHED.has(nextMark) ? 'reached' : 'ahead'

function TimelineItem({
  entry,
  mark,
  lineToNext,
}: {
  entry: TimelineEntry
  mark: TimelineMark
  lineToNext: LineStyle | null
}) {
  return (
    <li
      className={cn('relative pl-10', lineToNext && 'pb-8')}
      aria-current={mark === 'next' ? 'step' : undefined}
    >
      {lineToNext && (
        <span
          aria-hidden="true"
          className={cn(
            'absolute top-7 bottom-1 left-3 -ml-px border-l-2',
            lineToNext === 'reached'
              ? 'border-primary'
              : 'border-dashed border-muted-foreground/60',
          )}
        />
      )}
      <Marker mark={mark} />
      {entry.date && (
        <p className="text-sm leading-6 font-medium text-muted-foreground">{entry.date}</p>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="text-lg leading-snug font-semibold text-pretty text-foreground">
          {entry.title}
        </h3>
        <MarkBadge mark={mark} />
      </div>
      {entry.description && (
        <p className="mt-1 max-w-prose text-base leading-relaxed text-foreground">
          {entry.description}
        </p>
      )}
      {entry.link && (
        <p className="mt-2 text-base">
          <Link href={entry.link.href} external={entry.link.external}>
            {entry.link.label}
          </Link>
        </p>
      )}
    </li>
  )
}

const MARKER: Record<TimelineMark, string> = {
  done: 'bg-primary-fill text-primary-foreground',
  past: 'border-2 border-muted-foreground bg-muted text-muted-foreground',
  begun: 'border-4 border-muted-foreground bg-background',
  next: 'border-4 border-primary-fill bg-background ring-4 ring-primary/20',
  conditional: 'border-2 border-dashed border-warning-strong bg-background',
  later: 'border-2 border-muted-foreground bg-background',
  cancelled: 'border-2 border-destructive-strong bg-background text-destructive-strong',
  moved: 'border-2 border-warning-strong bg-background text-warning-strong',
}

/** What fills a marker; the others are empty, so a shape tells them apart without their color */
const MARKER_ICON: Partial<Record<TimelineMark, typeof Check>> = {
  done: Check,
  past: History,
  cancelled: X,
  moved: CalendarDays,
}

function Marker({ mark }: { mark: TimelineMark }) {
  const Icon = MARKER_ICON[mark]
  return (
    <span
      aria-hidden="true"
      className={cn(
        'absolute top-0 left-0 flex size-6 items-center justify-center rounded-full',
        MARKER[mark],
      )}
    >
      {Icon && <Icon className={mark === 'done' ? 'size-4' : 'size-3.5'} strokeWidth={3} />}
    </span>
  )
}

type MarkBadgeLook = { variant: BadgeProps['variant']; Icon: typeof Check; label: string }

/** Something under way that isn't the next thing has no badge: its own date says when it started */
const BADGE: Record<Exclude<TimelineMark, 'begun'>, MarkBadgeLook> = {
  done: { variant: 'category', Icon: Check, label: TIMELINE_STATUS_LABELS.done },
  past: { variant: 'outline', Icon: History, label: 'Past' },
  next: { variant: 'current', Icon: ArrowRight, label: TIMELINE_STATUS_LABELS.next },
  conditional: {
    variant: 'caution',
    Icon: CircleDashed,
    label: TIMELINE_STATUS_LABELS.conditional,
  },
  later: { variant: 'neutral', Icon: Clock, label: TIMELINE_STATUS_LABELS.later },
  cancelled: { variant: 'status', Icon: Ban, label: TIMELINE_STATUS_LABELS.cancelled },
  moved: { variant: 'caution', Icon: CalendarDays, label: TIMELINE_STATUS_LABELS.moved },
}

function MarkBadge({ mark }: { mark: TimelineMark }) {
  if (mark === 'begun') return null
  const { variant, Icon, label } = BADGE[mark]
  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      {label}
    </Badge>
  )
}
