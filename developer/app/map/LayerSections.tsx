import { Plus, X } from 'lucide-react'
import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'
import { Text } from '@/platform/ui/Text'

import { ROW, StatTiles } from './DetailsBlocks'
import { BreakGroup } from './FindingRows'
import { BUILD_GUARDS, groupFindings, isApart, measure, RULE_NAMES } from './layers'
import { HEADING } from './touch'
import type { MapFinding, MapTarget } from './types'

/**
 * MOCKUP (#1708): the To remove and To build sections of the details. To remove: the breaks in the total, their
 * places, files and rules, then one row per rule (its short name; a rule whose breaks sit inside one part, with no line
 * on the map, says so), each opening to its full rule, its files and the places in each; last, what is not in the
 * total, with its own count. To build: the ports, each with the breaks it replaces here and elsewhere.
 */

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** A section heading with the layer's mark (the cross or the plus) and its count with its unit. */
function LayerHeading({
  id,
  icon,
  title,
  count,
}: {
  id: string
  icon: React.ReactNode
  title: string
  count: string
}) {
  return (
    <Text variant="label" as="h3" id={id} className={cn(HEADING, 'flex items-center gap-1.5')}>
      {icon}
      {title}
      <span className="font-normal text-muted-foreground normal-case tabular-nums">{count}</span>
    </Text>
  )
}

const LIST = 'flex flex-col divide-y divide-border/60 rounded-lg border border-border/70'

export function ToRemoveSection({
  findings,
  ruleTitles,
  rulesWithLines,
  tiles = true,
  byArea,
}: {
  findings: readonly MapFinding[]
  ruleTitles: Record<string, string>
  rulesWithLines: ReadonlySet<string>
  /** The tiles; left out at the root, whose summary already gives the numbers */
  tiles?: boolean
  /** The "By area" list of the root or a group, before the rules */
  byArea?: React.ReactNode
}) {
  if (findings.length === 0) return null
  const counts = measure(findings, [])
  const grouped = groupFindings(findings, Object.keys(ruleTitles))
  return (
    <section aria-labelledby="details-to-remove" className="scroll-mt-4">
      <LayerHeading
        id="details-to-remove"
        icon={<X aria-hidden="true" className="size-3.5 text-destructive-strong" strokeWidth={3} />}
        title="To remove"
        count={plural(counts.breaks, 'break')}
      />
      <div className="mt-2 flex flex-col gap-2">
        {byArea}
        {counts.breaks > 0 && tiles ? (
          <StatTiles
            stats={[
              { label: 'breaks', value: counts.breaks },
              { label: 'places', value: counts.places },
              { label: 'files', value: counts.files },
              { label: 'rules', value: counts.rules },
            ]}
          />
        ) : null}
        {counts.breaks > 0 ? (
          <>
            <ul className={LIST}>
              {grouped.rules.map(([rule, own]) => (
                <BreakGroup
                  key={rule}
                  chip={rule}
                  name={RULE_NAMES[rule] ?? ruleTitles[rule] ?? rule}
                  full={ruleTitles[rule] ?? rule}
                  note={rulesWithLines.has(rule) ? undefined : 'No line on the map'}
                  findings={own}
                />
              ))}
            </ul>
          </>
        ) : null}
        {counts.apart > 0 ? (
          <>
            <Text variant="label" as="h4" className={cn(HEADING, 'mt-1 text-muted-foreground')}>
              Not in the total{' '}
              <span className="font-normal tabular-nums">{plural(counts.apart, 'break')}</span>
            </Text>
            <ul className={LIST}>
              {grouped.generated.length > 0 ? (
                <BreakGroup
                  chip="generated"
                  name="Generated registry"
                  full="In a generated file: one change to its generator fixes them all."
                  findings={grouped.generated}
                />
              ) : null}
              {grouped.guards.length > 0 ? (
                <BreakGroup
                  chip={BUILD_GUARDS[0]}
                  name="Build guard in use cases"
                  full="The build guard that L3 counts: phase three takes it out of use cases in one change."
                  findings={grouped.guards}
                />
              ) : null}
            </ul>
          </>
        ) : null}
      </div>
    </section>
  )
}

export function ToBuildSection({
  ports,
  scope,
  all,
  partOf,
  onSelect,
}: {
  ports: readonly MapTarget[]
  /** The findings of what is shown, to say how many breaks a port replaces here */
  scope: readonly MapFinding[]
  /** Every finding, for the breaks a port replaces elsewhere */
  all: readonly MapFinding[]
  partOf: (id: string) => number | undefined
  onSelect: (part: number) => void
}) {
  if (ports.length === 0) return null
  const replaced = (set: readonly MapFinding[], id: string) =>
    set.filter((f) => !isApart(f) && f.resolvedBy.includes(id)).length
  const rows = ports
    .map((port) => ({ port, here: replaced(scope, port.id), total: replaced(all, port.id) }))
    .sort((a, b) => b.here - a.here || b.total - a.total || a.port.name.localeCompare(b.port.name))
  const toBuild = ports.filter((p) => !p.exists).length
  return (
    <section aria-labelledby="details-to-build" className="scroll-mt-4">
      <LayerHeading
        id="details-to-build"
        icon={
          <Plus aria-hidden="true" className="size-3.5 text-muted-foreground" strokeWidth={3} />
        }
        title="To build"
        count={`${plural(toBuild, 'port')}${ports.length > toBuild ? `, ${ports.length - toBuild} built` : ''}`}
      />
      <ul className="-mx-2 mt-2 flex flex-col">
        {rows.map(({ port, here, total }) => {
          const part = partOf(port.id)
          const elsewhere = total - here
          return (
            <li key={port.id}>
              <Button
                variant="ghost"
                size="sm"
                className={ROW}
                onClick={() => (part === undefined ? undefined : onSelect(part))}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-4 shrink-0 items-center justify-center rounded-full border-2 border-muted-foreground bg-card text-muted-foreground',
                    !port.exists && 'border-dashed',
                  )}
                >
                  {port.exists ? null : <Plus className="size-2.5" strokeWidth={4} />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span title={port.name} className="truncate font-medium text-foreground">
                    {port.name}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {port.exists ? 'Built' : 'To build'}
                    {elsewhere > 0 ? ` · ${elsewhere} more in other areas` : ''}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {here > 0
                    ? `replaces ${plural(here, 'break')}`
                    : total > 0
                      ? 'none here'
                      : 'no breaks'}
                </span>
              </Button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** The root's summary of both layers: the whole refactoring in a few numbers, as the scanner sums it. */
export function OverallSection({
  findings,
  ports,
}: {
  findings: readonly MapFinding[]
  ports: readonly MapTarget[]
}) {
  const counts = measure(findings, ports)
  const replaced = findings.filter((f) => !isApart(f) && f.resolvedBy.length > 0).length
  return (
    <section aria-labelledby="details-overall" className="scroll-mt-4">
      <Text variant="label" as="h3" id="details-overall" className={HEADING}>
        Architecture changes
      </Text>
      <div className="mt-2 flex flex-col gap-2">
        <StatTiles
          stats={[
            { label: 'breaks to remove', value: counts.breaks, section: 'to-remove' },
            { label: 'places', value: counts.places },
            { label: 'files', value: counts.files },
            { label: 'ports to build', value: counts.ports, section: 'to-build' },
          ]}
        />
        <p className="text-sm text-foreground">
          {replaced} breaks go away once the ports are built; the other {counts.breaks - replaced}{' '}
          change code without a port. Not in the total: {plural(counts.apart, 'break')} in the
          generated registry and on the build guard.
        </p>
      </div>
    </section>
  )
}
