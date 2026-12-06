import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Badge } from '@/platform/ui/Badge'
import { Disclosure } from '@/platform/ui/Disclosure'

import type { MapFinding } from './types'

/** MOCKUP (#1708): the rows of the findings list: a rule (or a part not in the total), its files and their places. */

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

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
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {plural(own.length, 'break')}
              </span>
            </div>
            <div className="truncate font-mono text-xs text-muted-foreground">
              {file.slice(0, cut + 1)}
            </div>
            <ul className="mt-1 flex flex-col gap-0.5 border-l-2 border-destructive/60 pl-2">
              {own.map((f) => (
                <li
                  key={`${f.rule}|${f.place}`}
                  className="truncate font-mono text-xs text-foreground"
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

/** A row that opens to its files: a rule id (or a name) in a chip, its short name, a note, and its count. */
export function BreakGroup({
  chip,
  name,
  full,
  note,
  findings,
}: {
  chip: string
  name: string
  full: string
  note?: string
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
            <span className="flex min-h-10 min-w-0 flex-1 flex-col justify-center">
              <span
                className="line-clamp-2 font-normal text-foreground min-[400px]:line-clamp-1"
                title={name}
              >
                {name}
              </span>
              {note ? (
                <span className="truncate text-xs font-normal text-muted-foreground">{note}</span>
              ) : null}
            </span>
            <span className="w-8 shrink-0 text-right text-sm font-semibold text-foreground tabular-nums">
              {findings.length}
            </span>
          </span>
        }
      >
        <p className="pb-2 text-xs text-muted-foreground">{full}</p>
        <FileList findings={findings} />
      </Disclosure>
    </li>
  )
}
