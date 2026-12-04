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
   * Stacked with headings and counts in the controls panel; or one short list that wraps, with no headings (the
   * node marks, and the kinds drawn in a colour of their own when in scope), for the dock along the bottom and the
   * foot of the details
   */
  layout: 'stacked' | 'compact'
}

const SCOPE_NOTE: Record<Vocabulary['scope'], string> = {
  focus: 'Around the selected part. Light runs from a part to what it uses.',
  cluster: 'In the open areas.',
  overview: 'Each circle is an area, in its own colour. Click one to open it.',
}

/** The marks every node may carry: a ring for an area or a domain, a dot for a part, the dashed ring of one that
 * opens, the warning dot, and the arrow of a direction. */
function GlyphItems() {
  const ring = 'inline-block size-3 shrink-0 rounded-full border-2 border-foreground/80'
  return (
    <>
      <li className={CHIP}>
        <span aria-hidden="true" className={ring} />
        Area
      </li>
      <li className={CHIP}>
        <span
          aria-hidden="true"
          className="inline-block size-2.5 shrink-0 rounded-full bg-foreground/80"
        />
        Part
      </li>
      <li className={CHIP}>
        <span aria-hidden="true" className={cn(ring, 'border-dashed')} />
        More inside
      </li>
      <li className={CHIP}>
        <span aria-hidden="true" className="inline-block size-2 shrink-0 rounded-full bg-warning" />
        Has watch-outs
      </li>
      <li className={CHIP}>
        <span aria-hidden="true" className="text-foreground/80">
          →
        </span>
        Uses
      </li>
    </>
  )
}

type Chips = Pick<LegendsProps, 'model' | 'styles' | 'vocabulary'> & { counts: boolean }

/** The kinds drawn on the map in a colour of their own: every other part takes its domain's colour. */
const OWN_COLOUR = new Set(['data', 'api'])

/** One item per kind of part in scope (of `only` when given), with its colour, and its count when `counts`. */
function KindItems({ vocabulary, counts, only }: Chips & { only?: ReadonlySet<string> }) {
  return KINDS.filter(
    (kind) => vocabulary.kinds.has(kind.key) && (!only || only.has(kind.key)),
  ).map((kind) => (
    <li key={kind.key} className={CHIP}>
      <KindSwatch token={kind.token} />
      <span>{kind.label}</span>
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
        <StripeSwatch type={styles.layers[layer.key].type} token={styles.layers[layer.key].token} />
        <span className="truncate">{layer.label}</span>
        {counts ? <span className={COUNT}>{vocabulary.layers.get(layer.key)}</span> : null}
      </li>
    ))
}

/** The two legends, the colours of the kinds of part and the stripes of the lines, naming only what is in scope. */
export function Legends({ model, styles, vocabulary, layout }: LegendsProps) {
  const chips = { model, styles, vocabulary }
  // every item stays in view: the list wraps rather than scrolling (a scroller a keyboard cannot reach fails axe)
  if (layout === 'compact')
    return (
      <div role="group" aria-label="Legend">
        <ul className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11.5px] whitespace-nowrap">
          <GlyphItems />
          <KindItems {...chips} counts={false} only={OWN_COLOUR} />
        </ul>
      </div>
    )
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-y-4">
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
