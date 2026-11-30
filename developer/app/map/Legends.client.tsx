'use client'

import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Text } from '@/platform/ui/Text'

import { humanise } from './detailsShared'
import type { MapModel } from './model'
import type { Vocabulary } from './overview'
import { ShapeSwatch, StripeSwatch } from './Swatches'
import type { Styles } from './style'

const CHIP = 'flex min-w-0 items-center gap-1.5 text-xs text-foreground'
const COUNT = 'text-muted-foreground tabular-nums'

export type LegendsProps = {
  model: MapModel
  styles: Styles
  /** What is on screen now: the legend names only these, with their counts */
  vocabulary: Vocabulary
  /** Side by side, for the dock along the bottom; stacked in the narrow controls panel */
  layout: 'row' | 'stacked'
}

/**
 * The two legends, separate on purpose: the colours and shapes of the nodes, and the stripes of the lines. Each lists
 * only the kinds on screen, with how many, so it follows the folds, the module and layer switches and the focus.
 */
export function Legends({ model, styles, vocabulary, layout }: LegendsProps) {
  const layers = model.graph.layers.filter((layer) => vocabulary.layers.has(layer.key))
  return (
    <div className={cn('flex gap-x-8 gap-y-4', layout === 'row' ? 'flex-row' : 'flex-col')}>
      <section aria-labelledby="legend-nodes" className="min-w-0 flex-[3]">
        <Text variant="label" as="h3" id="legend-nodes">
          Node colours and shapes
        </Text>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
          {[...vocabulary.types].map(([type, count]) => (
            <li key={type} className={CHIP} title={model.graph.nodeTypes[type]?.what}>
              <ShapeSwatch shape={styles.nodes[type].shape} token={styles.nodes[type].token} />
              <span className="truncate">{humanise(type)}</span>
              <span className={COUNT}>{count}</span>
            </li>
          ))}
          <li className={cn(CHIP, 'text-muted-foreground')}>
            <span
              aria-hidden="true"
              className="inline-block size-4 shrink-0 rounded-full border-2 border-dashed border-muted-foreground"
            />
            Folded: double-click to open
          </li>
        </ul>
      </section>
      <section aria-labelledby="legend-lines" className="min-w-0 flex-[2]">
        <Text variant="label" as="h3" id="legend-lines">
          Line stripes
        </Text>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
          {layers.map((layer) => (
            <li key={layer.key} className={CHIP} title={layer.what}>
              <StripeSwatch
                dash={styles.layers[layer.key].dash}
                token={styles.layers[layer.key].token}
              />
              <span className="truncate">{layer.label}</span>
              <span className={COUNT}>{vocabulary.layers.get(layer.key)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">
          Counts are what is on screen. Light runs from a part to what it uses; thicker lines stand
          for more links.
        </p>
      </section>
    </div>
  )
}
