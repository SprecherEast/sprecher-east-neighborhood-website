import { Plus, X } from 'lucide-react'
import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Badge } from '@/platform/ui/Badge'
import { Button } from '@/platform/ui/Button'
import { Disclosure } from '@/platform/ui/Disclosure'
import { Text } from '@/platform/ui/Text'

import { ROW, StatTiles } from './DetailsBlocks'
import { groupFindings, measure, BUILD_GUARDS } from './layers'
import { HEADING } from './touch'
import type { MapFinding, MapTarget } from './types'

/**
 * MOCKUP (#1708): the To remove and To build sections of an area's or a domain's details. To remove: the breaks,
 * places and files, then the breaks grouped by rule, each rule opening to its files and the places in each; the
 * generated registry and the build guard are counted apart, last. To build: the ports, each with the breaks it
 * replaces.
 */

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** A section heading with the layer's mark: the cross or the plus, in the layer's colour, beside the words. */
function LayerHeading({
  id,
  icon,
  title,
  count,
}: {
  id: string
  icon: React.ReactNode
  title: string
  count: number
}) {
  return (
    <Text variant="label" as="h3" id={id} className={cn(HEADING, 'flex items-center gap-1.5')}>
      {icon}
      {title}
      <span className="text-muted-foreground tabular-nums">{count}</span>
    </Text>
  )
}

/** A file the break imports, shown from the folder it shares with the importing file, so it fits on one line. */
function relative(target: string, file: string): string {
  if (!target.startsWith('src/')) return target
  const a = target.split('/')
  const b = file.split('/')
  let i = 0
  while (i < a.length - 1 && i < b.length - 1 && a[i] === b[i]) i++
  return i >= 2 ? `…/${a.slice(i).join('/')}` : target
}

/** One break, as the place it is at: what is imported, or the call or field and its line. */
const breakText = (f: MapFinding) =>
  f.detail === 'import' || f.detail === 'type-only import'
    ? `${f.detail === 'import' ? 'imports' : 'type-imports'} ${relative(f.target, f.file)}`
    : f.detail

/** The files of a set of breaks, each with its places, the file's name first and its folder under it. */
function FileList({ findings }: { findings: readonly MapFinding[] }) {
  const files = new Map<string, MapFinding[]>()
  for (const f of findings) files.set(f.file, [...(files.get(f.file) ?? []), f])
  return (
    <ul className="flex flex-col gap-2 pb-1">
      {[...files].map(([file, own]) => {
        const cut = file.lastIndexOf('/')
        return (
          <li key={file} className="min-w-0">
            <div className="flex items-baseline gap-2">
              <code className="min-w-0 flex-1 truncate font-mono text-xs font-semibold text-foreground">
                {file.slice(cut + 1)}
              </code>
              <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                {plural(own.length, 'break')}
              </span>
            </div>
            <div className="truncate font-mono text-[11px] text-muted-foreground">
              {file.slice(0, cut + 1)}
            </div>
            <ul className="mt-1 flex flex-col gap-0.5 border-l-2 border-destructive/60 pl-2">
              {own.map((f) => (
                <li
                  key={`${f.rule}|${f.place}`}
                  className="truncate font-mono text-[11px] text-foreground"
                >
                  {breakText(f)}
                </li>
              ))}
            </ul>
          </li>
        )
      })}
    </ul>
  )
}

/** A row that opens to its files: a rule id (or a name) in a chip, its title in up to two lines, and its count. */
function BreakGroup({
  chip,
  title,
  findings,
}: {
  chip: string
  title: string
  findings: readonly MapFinding[]
}) {
  return (
    <li>
      <Disclosure
        variant="row"
        className="px-2"
        summary={
          <span className="flex min-w-0 flex-1 items-center gap-2 py-1 text-left text-sm">
            <Badge
              variant="outline"
              size="xs"
              className={cn('shrink-0 justify-center font-mono', chip.length <= 3 && 'w-11')}
            >
              {chip}
            </Badge>
            <span className="line-clamp-2 min-w-0 flex-1 font-normal text-foreground">{title}</span>
            <span className="w-7 shrink-0 text-right text-xs font-semibold text-foreground tabular-nums">
              {findings.length}
            </span>
          </span>
        }
      >
        <p className="pb-2 text-xs text-muted-foreground">{title}</p>
        <FileList findings={findings} />
      </Disclosure>
    </li>
  )
}

const LIST = 'flex flex-col divide-y divide-border/60 rounded-[10px] border border-border/70'

export function ToRemoveSection({
  findings,
  ports,
  ruleTitles,
}: {
  findings: readonly MapFinding[]
  ports: readonly MapTarget[]
  ruleTitles: Record<string, string>
}) {
  if (findings.length === 0) return null
  const counts = measure(findings, ports)
  const grouped = groupFindings(findings, Object.keys(ruleTitles))
  return (
    <section aria-labelledby="details-to-remove" className="scroll-mt-4">
      <LayerHeading
        id="details-to-remove"
        icon={<X aria-hidden="true" className="size-3.5 text-destructive-strong" strokeWidth={3} />}
        title="To remove"
        count={counts.breaks}
      />
      <div className="mt-2 flex flex-col gap-2">
        <StatTiles
          stats={[
            { label: 'breaks', value: counts.breaks },
            { label: 'places', value: counts.places },
            { label: 'files', value: counts.files },
            { label: 'rules', value: new Set(findings.map((f) => f.rule)).size },
          ]}
        />
        <ul className={LIST}>
          {grouped.rules.map(([rule, own]) => (
            <BreakGroup key={rule} chip={rule} title={ruleTitles[rule] ?? rule} findings={own} />
          ))}
        </ul>
        {grouped.generated.length + grouped.guards.length > 0 ? (
          <>
            <Text variant="label" as="h4" className={cn(HEADING, 'mt-1 text-muted-foreground')}>
              Counted apart
            </Text>
            <ul className={LIST}>
              {grouped.generated.length > 0 ? (
                <BreakGroup
                  chip="generated"
                  title="In the generated registry: one change to its generator fixes them"
                  findings={grouped.generated}
                />
              ) : null}
              {grouped.guards.length > 0 ? (
                <BreakGroup
                  chip={BUILD_GUARDS[0]}
                  title="The build guard in use cases (L3): phase three takes it out"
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
  partOf,
  onSelect,
}: {
  ports: readonly MapTarget[]
  partOf: (id: string) => number | undefined
  onSelect: (part: number) => void
}) {
  if (ports.length === 0) return null
  const sorted = [...ports].sort((a, b) => b.findings - a.findings || a.name.localeCompare(b.name))
  return (
    <section aria-labelledby="details-to-build" className="scroll-mt-4">
      <LayerHeading
        id="details-to-build"
        icon={
          <Plus aria-hidden="true" className="size-3.5 text-muted-foreground" strokeWidth={3} />
        }
        title="To build"
        count={ports.filter((p) => !p.exists).length}
      />
      <ul className="-mx-2 mt-2 flex flex-col">
        {sorted.map((port) => {
          const part = partOf(port.id)
          const rules = Object.entries(port.rules)
            .map(([rule, n]) => `${rule} ${n}`)
            .join(' · ')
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
                    'inline-block size-3 shrink-0 rounded-full border-2 border-muted-foreground bg-card',
                    !port.exists && 'border-dashed',
                  )}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span title={port.name} className="truncate font-medium text-foreground">
                    {port.name}
                  </span>
                  <span className="truncate text-[11px] text-muted-foreground">
                    {port.exists ? 'Exists' : 'To build'}
                    {rules ? ` · ${rules}` : ''}
                  </span>
                </span>
                <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                  {port.findings > 0 ? `replaces ${port.findings}` : 'no breaks'}
                </span>
              </Button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
