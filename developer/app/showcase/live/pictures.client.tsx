'use client'

import type { ChartSpec } from '@/platform/lib/chart/spec'
import { Caption } from '@/platform/ui/Caption'
import { Chart } from '@/platform/ui/chart/Chart'
import { Media } from '@/platform/ui/Media'

import grooveAndGlide from '../pictures/groove-and-glide.jpg'
import holidayTrees from '../pictures/holiday-trees.jpg'
import { Playground } from './Playground.client'

const PICTURES = {
  trees: {
    src: holidayTrees,
    alt: 'A City crew member lifts a bare holiday tree into the back of a collection truck',
    caption: 'City crews collect holiday trees in January.',
  },
  skating: {
    src: grooveAndGlide,
    alt: 'Drawing of the Door Creek Park shelter on a winter evening',
    caption: 'The shelter at Door Creek Park.',
  },
} as const

export function LiveImage() {
  return (
    <Playground
      name="Image"
      settings={{
        picture: {
          kind: 'choice',
          label: 'Picture',
          start: 'trees',
          options: { trees: 'Trees', skating: 'Skating' },
        },
        caption: { kind: 'switch', label: 'Caption', start: true },
      }}
    >
      {({ picture, caption }) => (
        <figure className="w-full">
          <span className="relative block aspect-video w-full overflow-hidden rounded-lg">
            <Media
              src={PICTURES[picture].src}
              alt={PICTURES[picture].alt}
              fill
              imgClassName="object-cover"
            />
          </span>
          {caption && (
            <Caption as="figcaption" className="mt-2">
              {PICTURES[picture].caption}
            </Caption>
          )}
        </figure>
      )}
    </Playground>
  )
}

/** The budget post's own numbers, in percent */
const BUDGET = [
  { key: 'safety', label: 'Public safety', value: 40.8 },
  { key: 'debt', label: 'Debt service', value: 16.9 },
  { key: 'works', label: 'Public works', value: 11.9 },
  { key: 'transport', label: 'Transportation', value: 7.9 },
]

export function LiveChart() {
  return (
    <Playground
      name="Chart"
      settings={{
        palette: {
          kind: 'choice',
          label: 'Colors',
          start: 'default',
          options: { default: 'Usual', warm: 'Warm' },
        },
        bars: { kind: 'number', label: 'Bars', min: 2, max: BUDGET.length, start: 4 },
        heading: { kind: 'switch', label: 'Title', start: true },
      }}
    >
      {({ palette, bars, heading }) => {
        const spec: ChartSpec = {
          kind: 'bar',
          orientation: 'horizontal',
          title: 'Public safety takes the biggest share',
          summary: 'Each share of the 2027 day-to-day budget.',
          unit: 'percent',
          palette,
          data: BUDGET.slice(0, bars),
        }
        return (
          <Chart
            className="w-full"
            spec={spec}
            zoom={false}
            numbers="screen-reader"
            heading={heading ? 'visible' : 'screen-reader'}
          />
        )
      }}
    </Playground>
  )
}
