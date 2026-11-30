import React, { useState } from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'

import type { DetailsContentProps } from './detailsShared'
import { rankNeighbours } from './focus'
import { connections, groupByLayer } from './links'
import { NodeButton } from './NodeButton'
import { StripeSwatch } from './Swatches'
import { COARSE_TARGET } from './touch'

/**
 * One direction of a part's connections (what it uses, or what uses it): the most connected neighbours first,
 * at most twelve until "+N more" is pressed, grouped by the kind of relationship.
 */
export function NeighbourList({
  direction,
  ...props
}: DetailsContentProps & { direction: 'uses' | 'usedBy' }) {
  const { model, styles, node, onSelect } = props
  const [all, setAll] = useState(false)
  const list = connections(model, node)[direction]
  const ranked = rankNeighbours(model, list, all ? Infinity : undefined)
  if (list.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        {direction === 'uses'
          ? 'It does not use anything the map knows about.'
          : 'Nothing the map knows about uses it.'}
      </p>
    )
  const labels = new Map(model.graph.layers.map((l) => [l.key, l.label]))
  const kept = new Set(ranked.shown.map((c) => c.other))
  const firstEach = list.filter(
    (c, i) => kept.has(c.other) && list.findIndex((d) => d.other === c.other) === i,
  )
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground">
        {direction === 'uses' ? 'What this part builds on.' : 'What builds on this part.'} The most
        connected come first.
      </p>
      {groupByLayer(model, firstEach).map((group) => (
        <section key={group.layer} aria-label={labels.get(group.layer) ?? group.layer}>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <StripeSwatch
              dash={styles.layers[group.layer]?.dash ?? 'solid'}
              token={styles.layers[group.layer]?.token ?? 'primary'}
              className="w-5"
            />
            {labels.get(group.layer) ?? group.layer}
          </p>
          <ul className="mt-1">
            {group.items.map((item) => (
              <li key={item.edge}>
                <NodeButton
                  model={model}
                  node={item.other}
                  onSelect={onSelect}
                  note={model.edges[item.edge].type}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {ranked.more > 0 ? (
        <Button
          variant="secondary"
          size="sm"
          className={cn('self-start', COARSE_TARGET)}
          onClick={() => setAll(true)}
        >
          +{ranked.more} more
        </Button>
      ) : null}
    </div>
  )
}
