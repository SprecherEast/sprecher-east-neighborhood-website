import { Plus, X } from 'lucide-react'
import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'
import { Text } from '@/platform/ui/Text'

import { ROW, StatTiles } from './DetailsBlocks'
import { counted } from './disclosure'
import { ViolationGroup, type FindingLinks } from './FindingRows'
import { groupFindings, measure, RULE_NAMES } from './layers'
import { HEADING } from './touch'
import type { MapFinding, MapTarget } from './types'

/**
 * The To remove and To build sections of the details. To remove: the violations, their locations, files and rules,
 * and how many are quick fixes, then one row per rule (its short name; a rule whose violations sit inside one part,
 * with no line on the map, says so), each opening to its full rule, what replaces it, its files (each with its GitHub
 * and VS Code buttons) and the locations in each, a quick fix tagged and the port that replaces it named. To build:
 * the ports, each with the violations it replaces here and elsewhere.
 */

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
  links,
  portName,
}: FindingLinks & {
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
        count={counted(counts.violations, 'violation')}
      />
      <div className="mt-2 flex flex-col gap-2">
        {byArea}
        {tiles ? <StatTiles stats={removeTiles(counts)} /> : null}
        {counts.quickFixes > 0 ? (
          <Text variant="small" className="text-muted-foreground">
            {counted(counts.quickFixes, 'quick fix')} among them, tagged below.
          </Text>
        ) : null}
        <ul className={LIST}>
          {grouped.map(([rule, own]) => (
            <ViolationGroup
              key={rule}
              chip={rule}
              name={RULE_NAMES[rule] ?? ruleTitles[rule] ?? rule}
              full={ruleTitles[rule] ?? rule}
              note={rulesWithLines.has(rule) ? undefined : 'No line on the map'}
              replacement={own.find((f) => f.replacement)?.replacement ?? undefined}
              findings={own}
              links={links}
              portName={portName}
            />
          ))}
        </ul>
      </div>
    </section>
  )
}

/** The To remove tiles: always four, so they fill whole rows at any width (the quick fixes are said under them). */
const removeTiles = (c: ReturnType<typeof measure>) => [
  { label: 'violations', value: c.violations },
  { label: 'locations', value: c.locations },
  { label: 'files', value: c.files },
  { label: 'rules', value: c.rules },
]

export function ToBuildSection({
  ports,
  scope,
  all,
  partOf,
  onSelect,
}: {
  ports: readonly MapTarget[]
  /** The findings of what is shown, to say how many violations a port replaces here */
  scope: readonly MapFinding[]
  /** Every finding, for the violations a port replaces elsewhere */
  all: readonly MapFinding[]
  partOf: (id: string) => number | undefined
  onSelect: (part: number) => void
}) {
  if (ports.length === 0) return null
  const replaced = (set: readonly MapFinding[], id: string) =>
    set.filter((f) => f.resolvedBy.includes(id)).length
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
        count={`${counted(toBuild, 'port')}${ports.length > toBuild ? `, ${ports.length - toBuild} built` : ''}`}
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
                    ? `replaces ${counted(here, 'violation')}`
                    : total > 0
                      ? 'none here'
                      : 'no violations'}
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
  const replaced = findings.filter((f) => f.resolvedBy.length > 0).length
  return (
    <section aria-labelledby="details-overall" className="scroll-mt-4">
      <Text variant="label" as="h3" id="details-overall" className={HEADING}>
        Architecture changes
      </Text>
      <div className="mt-2 flex flex-col gap-2">
        <StatTiles
          stats={[
            { label: 'violations to remove', value: counts.violations, section: 'to-remove' },
            { label: 'locations', value: counts.locations },
            { label: 'files', value: counts.files },
            { label: 'ports to build', value: counts.ports, section: 'to-build' },
          ]}
        />
        <p className="text-sm text-foreground">
          {counted(replaced, 'violation')} go away once the ports are built; the other{' '}
          {counts.violations - replaced} change code without a port
          {counts.quickFixes > 0 ? `, ${counted(counts.quickFixes, 'quick fix')} among them` : ''}.
        </p>
      </div>
    </section>
  )
}
