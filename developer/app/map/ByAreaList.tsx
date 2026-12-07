import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'
import { Text } from '@/platform/ui/Text'

import { ROW } from './DetailsBlocks'
import { counted } from './disclosure'
import { HEADING } from './touch'

/** The "By area" list of the root and a group. */

/** One row of the "By area" list: an area (or a group's violations outside its areas), its violations and files. */
export type AreaRow = { id: string; name: string; violations: number; files: number }

/** The violations of a group or of the whole site by area, largest first: the table a refactoring is scoped from. */
export function ByAreaList({
  rows,
  onOpen,
}: {
  rows: readonly AreaRow[]
  onOpen: (id: string) => void
}) {
  if (rows.length < 2) return null
  return (
    <section aria-label="By area">
      <Text variant="label" as="h4" className={cn(HEADING, 'text-muted-foreground')}>
        By area
      </Text>
      <ul className="-mx-2 mt-1 flex flex-col">
        {rows.map((row) => (
          <li key={row.id}>
            <Button variant="ghost" size="sm" className={ROW} onClick={() => onOpen(row.id)}>
              <span className="min-w-0 flex-1 font-medium break-words whitespace-normal text-foreground">
                {row.name}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {counted(row.files, 'file')}
              </span>
              <span className="w-20 shrink-0 text-right text-sm font-semibold text-foreground tabular-nums">
                {counted(row.violations, 'violation')}
              </span>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
