import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Switch } from '@/platform/ui/Switch.client'

import { kindByKey } from './kinds'
import { BUSY_LINKS, type Reveal, type Show } from './reveal'
import { SphereSwatch, tokenColour } from './Swatches'
import { COARSE_TARGET } from './touch'
import type { MapState } from './useMapState'

const ROWS: readonly {
  key: keyof Reveal
  label: string
  busy: string
  kind: string
  type: string[]
}[] = [
  {
    key: 'tables',
    label: 'Database tables',
    busy: 'Busy tables only',
    kind: 'data',
    type: ['collection', 'global'],
  },
  {
    key: 'endpoints',
    label: 'API endpoints',
    busy: 'Busy endpoints only',
    kind: 'api',
    type: ['endpoint'],
  },
]

/**
 * The switches that draw more parts: the database tables and the API endpoints, in their areas and around the
 * selected part, each with a sub-switch for only the busy ones (`BUSY_LINKS` relationships or more).
 */
export function RevealSection({ m }: { m: MapState }) {
  const { reveal, setReveal } = m.drill
  const set = (key: keyof Reveal, show: Show) => setReveal({ ...reveal, [key]: show })
  return (
    <ul className="mt-3 flex flex-col gap-0.5 border-t border-border/50 pt-3">
      {ROWS.map((row) => {
        const count = m.model.nodes.filter((n) => row.type.includes(n.type)).length
        const colour = tokenColour(kindByKey(row.kind).token)
        return (
          <li key={row.key} className="flex flex-col">
            <div className="flex items-center gap-[9px]">
              <Switch
                size="compact"
                colour={colour}
                className={cn('min-w-0 flex-1 py-1', COARSE_TARGET)}
                checked={reveal[row.key] !== 'off'}
                onCheckedChange={(on) => set(row.key, on ? 'all' : 'off')}
                label={
                  <span className="min-w-0">
                    {row.label}{' '}
                    <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
                  </span>
                }
              />
              <SphereSwatch colour={colour} className="size-3" />
            </div>
            <Switch
              size="compact"
              colour={colour}
              className={cn('py-1 pl-4', COARSE_TARGET)}
              checked={reveal[row.key] === 'busy'}
              disabled={reveal[row.key] === 'off'}
              onCheckedChange={(on) => set(row.key, on ? 'busy' : 'all')}
              label={
                <span className="min-w-0 text-sm">
                  {row.busy}{' '}
                  <span className="text-xs text-muted-foreground">{BUSY_LINKS}+ links</span>
                </span>
              }
            />
          </li>
        )
      })}
    </ul>
  )
}
