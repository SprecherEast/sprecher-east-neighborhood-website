import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Badge } from '@/platform/ui/Badge'
import { Disclosure } from '@/platform/ui/Disclosure'

import { counted } from './disclosure'
import { FileLinkButtons } from './FileLinkButtons'
import { fileLinks, type FileLinks } from './links'
import type { MapFinding, MapGraph } from './types'

/**
 * The rows of the findings list: a rule, what replaces it, its files (each opening in GitHub and VS Code) and their
 * locations, each with the port that replaces it where one does.
 */

/** What the rows need from the map: a file's links, and a port's name by its id. */
export type FindingLinks = { links: FileLinks; portName: (id: string) => string }

/** What the findings list opens and names: each file on GitHub and in VS Code, each port by its name. */
export function findingLinks(
  graph: Pick<MapGraph, 'repository' | 'targets'>,
  checkout: string,
): FindingLinks {
  const names = new Map((graph.targets ?? []).map((t) => [t.id, t.name]))
  return {
    links: fileLinks(graph.repository, checkout),
    portName: (id) => names.get(id) ?? id,
  }
}

/** A file the violation imports, shown from the folder it shares with the importing file, so it fits on one line. */
function relative(target: string, file: string): string {
  if (!target.startsWith('src/')) return target
  const a = target.split('/')
  const b = file.split('/')
  let i = 0
  while (i < a.length - 1 && i < b.length - 1 && a[i] === b[i]) i++
  return i >= 2 ? `…/${a.slice(i).join('/')}` : target
}

/** One violation, as the location it is at: what is imported, or the call or field and its line. */
const violationText = (f: MapFinding) =>
  f.detail === 'import' || f.detail === 'type-only import'
    ? `${f.detail === 'import' ? 'imports' : 'type-imports'} ${relative(f.target, f.file)}`
    : f.detail

/** The files of a set of violations, each with its locations, the file's name first and its folder under it. */
function FileList({
  findings,
  links,
  portName,
}: { findings: readonly MapFinding[] } & FindingLinks) {
  const files = new Map<string, MapFinding[]>()
  for (const f of findings) files.set(f.file, [...(files.get(f.file) ?? []), f])
  return (
    <ul className="flex flex-col gap-2 pb-1">
      {[...files].map(([file, own]) => {
        const cut = file.lastIndexOf('/')
        return (
          <li key={file} className="min-w-0">
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate font-mono text-xs font-semibold text-foreground">
                {file.slice(cut + 1)}
              </code>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {counted(own.length, 'violation')}
              </span>
              <FileLinkButtons file={file} links={links} name={file} />
            </div>
            <div className="truncate font-mono text-xs text-muted-foreground">
              {file.slice(0, cut + 1)}
            </div>
            <ul className="mt-1 flex flex-col gap-0.5 border-l-2 border-destructive/60 pl-2">
              {own.map((f) => (
                <li key={`${f.rule}|${f.location}|${f.target}|${f.detail}`} className="min-w-0">
                  <span className="flex min-w-0 items-center gap-1.5 font-mono text-xs text-foreground">
                    <span className="min-w-0 truncate">{violationText(f)}</span>
                    {f.quickFix ? (
                      <Badge variant="outline" size="xs" className="shrink-0 font-sans">
                        quick fix
                      </Badge>
                    ) : null}
                  </span>
                  {f.resolvedBy.length > 0 ? (
                    <span className="block truncate text-xs text-muted-foreground">
                      Replaced by {f.resolvedBy.map(portName).join(', ')}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * A row that opens to its rule, what replaces it, and its files: a rule id (or a name) in a chip, its short name, a
 * note, and its count.
 */
export function ViolationGroup({
  chip,
  name,
  full,
  note,
  replacement,
  findings,
  links,
  portName,
}: {
  chip: string
  name: string
  full: string
  note?: string
  /** The rule's replacement, the same for every finding of the rule */
  replacement?: string
  findings: readonly MapFinding[]
} & FindingLinks) {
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
            <span className="flex min-h-10 min-w-0 flex-1 flex-col justify-center">
              <span className="font-normal break-words text-foreground" title={name}>
                {name}
              </span>
              {note ? (
                <span className="text-xs font-normal break-words text-muted-foreground">
                  {note}
                </span>
              ) : null}
            </span>
            <span className="w-8 shrink-0 text-right text-sm font-semibold text-foreground tabular-nums">
              {findings.length}
            </span>
          </span>
        }
      >
        <p className="pb-2 text-xs text-muted-foreground">{full}</p>
        {replacement ? (
          <p className="pb-2 text-xs text-foreground">
            <span className="font-semibold">Replace with:</span> {replacement}
          </p>
        ) : null}
        <FileList findings={findings} links={links} portName={portName} />
      </Disclosure>
    </li>
  )
}
