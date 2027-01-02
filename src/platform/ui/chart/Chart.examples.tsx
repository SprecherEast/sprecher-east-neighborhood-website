import { defineExample } from '@/platform/ui/example'

import { Chart, type ChartProps } from './Chart'

type Spec = ChartProps['spec']
type Kind = Spec['kind']
type Unit = Spec['unit']
type Numbers = NonNullable<ChartProps['numbers']>
type Heading = NonNullable<ChartProps['heading']>
type Palette = NonNullable<Spec['palette']>
type Mode = Extract<Spec, { kind: 'units' }>['mode']

const BAR: Extract<Spec, { kind: 'bar' }> = {
  kind: 'bar',
  orientation: 'horizontal',
  title: 'Sample: garden hours by task',
  summary: 'Made-up figures. Planting takes the most hours.',
  unit: 'count',
  data: [
    { key: 'planting', label: 'Planting', value: 12 },
    { key: 'weeding', label: 'Weeding', value: 8 },
    { key: 'watering', label: 'Watering', value: 4 },
  ],
}

const UNITS: Extract<Spec, { kind: 'units' }> = {
  kind: 'units',
  mode: 'perHundred',
  title: 'Sample: each $100 of a picnic fund',
  summary: 'Made-up figures. Food takes more than half.',
  unit: 'usd',
  unitNote: 'Food includes the drinks.',
  groups: [
    {
      key: 'fund',
      label: 'Picnic fund',
      total: 400,
      data: [
        { key: 'food', label: 'Food', value: 240 },
        { key: 'games', label: 'Games', value: 100 },
        { key: 'supplies', label: 'Supplies', value: 60, pattern: 'hatch' },
      ],
    },
  ],
}

const TILES: Extract<Spec, { kind: 'units' }> = {
  kind: 'units',
  mode: 'each',
  title: 'Sample: plants in one garden bed',
  summary: 'Made-up figures, one tile for each kind of plant.',
  unit: 'count',
  unitNote: 'Each tile is one kind of plant.',
  groups: [
    {
      key: 'bed',
      label: 'Garden bed',
      data: [
        { key: 'beans', label: 'Beans', value: 9 },
        { key: 'kale', label: 'Kale', value: 6 },
        { key: 'herbs', label: 'Herbs', value: 4 },
      ],
    },
  ],
}

const STACKED: Extract<Spec, { kind: 'stacked' }> = {
  kind: 'stacked',
  orientation: 'horizontal',
  title: 'Sample: garden hours by month',
  summary: 'Made-up figures: hours done, and hours still planned.',
  unit: 'count',
  x: ['April', 'May'],
  series: [
    { key: 'done', label: 'Done', values: [12, 6] },
    { key: 'planned', label: 'Planned', values: [8, 10], pattern: 'hatch' },
  ],
  rowNotes: ['Most of April is done', 'Most of May is ahead'],
}

const BREAKDOWN: Extract<Spec, { kind: 'breakdown' }> = {
  kind: 'breakdown',
  title: 'Sample: a club budget',
  summary: 'Made-up figures: a $10,000 budget, biggest part first.',
  unit: 'usd',
  squareValue: 100,
  areas: [
    {
      key: 'events',
      label: 'Events',
      value: 5000,
      pieces: [
        { key: 'picnic', label: 'Picnic', value: 3000, shown: true },
        { key: 'movie', label: 'Movie night', value: 2000 },
      ],
    },
    { key: 'garden', label: 'Garden', value: 3000 },
    { key: 'supplies', label: 'Supplies', value: 2000 },
  ],
}

export const Default = defineExample({
  purpose: 'Bar: compare a few amounts. The visx adapter draws them as one SVG',
  render: () => (
    <Chart
      spec={{ ...BAR, title: 'Sample: garden hours', summary: 'Made-up figures.' }}
      zoom={false}
      numbers="screen-reader"
    />
  ),
})

export const Units = defineExample({
  purpose: 'Units, per hundred: show shares of $100 as squares. The css adapter draws plain HTML',
  render: () => <Chart spec={UNITS} />,
})

export const Tiles = defineExample({
  purpose: 'Units, each: one tile for each named amount. The css adapter draws plain HTML',
  render: () => <Chart spec={TILES} />,
})

export const Stacked = defineExample({
  purpose: 'Stacked: totals split into the same parts, row by row. The visx adapter draws it',
  render: () => <Chart spec={STACKED} />,
})

export const Breakdown = defineExample({
  purpose:
    'Breakdown: where a dollar total goes, ranked. The breakdown adapter draws it full width',
  render: () => <Chart spec={BREAKDOWN} />,
})

// `Record`s over the spec's choices: one added to the chart fails the type-check until listed
export const PickAKind = defineExample({
  purpose: 'Every kind of chart the spec allows, one at a time',
  settings: {
    kind: { kind: 'choice', options: ['units', 'bar', 'stacked', 'breakdown'], default: 'bar' },
  },
  render: ({ kind }) => {
    const specs: Record<Kind, Spec> = {
      units: UNITS,
      bar: BAR,
      stacked: STACKED,
      breakdown: BREAKDOWN,
    }
    return <Chart spec={specs[kind]} />
  },
})

export const UnitModes = defineExample({
  purpose: 'The two units modes: squares out of 100, or one tile each',
  settings: { mode: { kind: 'choice', options: ['perHundred', 'each'], default: 'perHundred' } },
  render: ({ mode }) => {
    const specs: Record<Mode, Spec> = { perHundred: UNITS, each: TILES }
    return <Chart spec={specs[mode]} />
  },
})

export const Measures = defineExample({
  purpose: 'What a number counts: dollars, percent, mills or a plain count',
  settings: {
    unit: { kind: 'choice', options: ['usd', 'percent', 'mills', 'count'], default: 'percent' },
  },
  render: ({ unit }) => {
    const titles: Record<Unit, string> = {
      usd: 'Sample amounts in dollars',
      percent: 'Sample shares in percent',
      mills: 'Sample rates in mills',
      count: 'Sample counts',
    }
    return (
      <Chart
        spec={{
          ...BAR,
          unit,
          title: titles[unit],
          summary: 'Made-up figures.',
          data: [
            { key: 'first', label: 'First sample', value: 60 },
            { key: 'second', label: 'Second sample', value: 40 },
          ],
        }}
      />
    )
  },
})

export const Palettes = defineExample({
  purpose: 'The usual colors, or warm orange and gray; stripes and words tell the parts apart too',
  render: () => {
    const names: Record<Palette, string> = { default: 'usual colors', warm: 'warm colors' }
    return (
      <div className="flex flex-col gap-6">
        {(Object.keys(names) as Palette[]).map((palette) => (
          <Chart
            key={palette}
            spec={{ ...STACKED, palette, title: `Sample hours in ${names[palette]}` }}
          />
        ))}
      </div>
    )
  },
})

export const CaptionAndSource = defineExample({
  purpose: 'A caption: when the figures are from, their source, and how sure we are',
  render: () => (
    <Chart
      spec={{
        ...BAR,
        asOf: 'Sample figures, spring',
        certainty: 'estimate',
        sources: [{ label: 'Sample source at example.com', href: 'https://example.com' }],
        finePrint: 'These numbers are made up to show the layout.',
      }}
    />
  ),
})

export const Options = defineExample({
  purpose: 'With or without Enlarge, and where the title and the numbers table go',
  settings: {
    zoom: { kind: 'boolean', default: true },
    numbers: {
      kind: 'choice',
      options: ['disclosure', 'screen-reader'],
      default: 'disclosure',
    },
    heading: { kind: 'choice', options: ['visible', 'screen-reader'], default: 'visible' },
  },
  render: ({ zoom, numbers, heading }) => {
    const tables: Record<Numbers, Numbers> = {
      disclosure: 'disclosure',
      'screen-reader': 'screen-reader',
    }
    const headings: Record<Heading, Heading> = {
      visible: 'visible',
      'screen-reader': 'screen-reader',
    }
    return <Chart spec={BAR} zoom={zoom} numbers={tables[numbers]} heading={headings[heading]} />
  },
})
