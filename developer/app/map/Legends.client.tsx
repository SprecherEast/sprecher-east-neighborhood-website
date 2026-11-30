'use client'

import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Text } from '@/platform/ui/Text'

import type { Vocabulary } from './focus'
import { KINDS } from './kinds'
import type { MapModel } from './model'
import type { Styles } from './style'
import { KindSwatch, StripeSwatch } from './Swatches'

const CHIP = 'flex min-w-0 items-center gap-1.5 text-xs text-foreground'
const COUNT = 'text-muted-foreground tabular-nums'

export type LegendsProps = {
  model: MapModel
  styles: Styles
  /** What is in scope now (the focus, the open areas, or the overview): the legend names only these */
  vocabulary: Vocabulary
  /**
   * Side by side, for the dock along the bottom; stacked in the narrow controls panel; one short list with no
   * headings, kept in view at the foot of the details where the legend cannot dock
   */
  layout: 'row' | 'stacked' | 'compact'
}

const SCOPE_NOTE: Record<Vocabulary['scope'], string> = {
  focus: 'Around the selected part. Light runs from a part to what it uses.',
  cluster: 'In the open areas.',
  overview: 'Each circle is an area, in its own colour. Click one to open it.',
}

type Chips = Pick<LegendsProps, 'model' | 'styles' | 'vocabulary'> & { counts: boolean }

/** One item per kind of part in scope, with its colour, and its count when `counts`. */
function KindItems({ vocabulary, counts }: Chips) {
  return KINDS.filter((kind) => vocabulary.kinds.has(kind.key)).map((kind) => (
    <li key={kind.key} className={CHIP}>
      <KindSwatch token={kind.token} />
      <span className="truncate">{kind.label}</span>
      {counts ? <span className={COUNT}>{vocabulary.kinds.get(kind.key)}</span> : null}
    </li>
  ))
}

/** One item per line type in scope, with its stripe, and its count when `counts`. */
function LayerItems({ model, styles, vocabulary, counts }: Chips) {
  return model.graph.layers
    .filter((layer) => vocabulary.layers.has(layer.key))
    .map((layer) => (
      <li key={layer.key} className={CHIP} title={layer.what}>
        <StripeSwatch dash={styles.layers[layer.key].dash} token={styles.layers[layer.key].token} />
        <span className="truncate">{layer.label}</span>
        {counts ? <span className={COUNT}>{vocabulary.layers.get(layer.key)}</span> : null}
      </li>
    ))
}

/** The two legends, the colours of the kinds of part and the stripes of the lines, naming only what is in scope. */
export function Legends({ model, styles, vocabulary, layout }: LegendsProps) {
  const chips = { model, styles, vocabulary }
  if (layout === 'compact')
    return (
      <ul role="group" aria-label="Legend" className="flex flex-wrap gap-x-4 gap-y-1">
        <KindItems {...chips} counts={false} />
        <LayerItems {...chips} counts={false} />
      </ul>
    )
  return (
    <div className="flex flex-col gap-3">
      <div className={cn('flex gap-x-8 gap-y-4', layout === 'row' ? 'flex-row' : 'flex-col')}>
        <section aria-labelledby="legend-nodes" className="min-w-0 flex-[3]">
          <Text variant="label" as="h3" id="legend-nodes">
            Kinds of part
          </Text>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
            <KindItems {...chips} counts />
          </ul>
        </section>
        {vocabulary.layers.size > 0 ? (
          <section aria-labelledby="legend-lines" className="min-w-0 flex-[2]">
            <Text variant="label" as="h3" id="legend-lines">
              Line stripes
            </Text>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
              <LayerItems {...chips} counts />
            </ul>
          </section>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">{SCOPE_NOTE[vocabulary.scope]}</p>
    </div>
  )
}
