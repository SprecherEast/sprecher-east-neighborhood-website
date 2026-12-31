import { defineExample } from './example'
import { Legend, type LegendProps, type LegendSwatchItem } from './Legend'
import { Text } from './Text'

type Attach = NonNullable<LegendProps['attach']>
type Columns = NonNullable<LegendProps['columns']>
type Slot = LegendSwatchItem['slot']

// `Record`s over the legend's choices: one added to `Legend` fails the type-check until listed
const ATTACH: Record<Attach, string> = {
  panel: 'A boxed panel, under a picture',
  none: 'A plain list, under a chart',
}
const COLUMNS: Record<Columns, Columns> = { auto: 'auto', one: 'one', fit: 'fit' }
const SLOTS: Record<Slot, string> = {
  1: 'Parks',
  2: 'Schools',
  3: 'Library',
  4: 'Roads',
  5: 'Safety',
  6: 'Other',
}

const PLACES = [
  { label: 'Shelter', text: 'Where we meet' },
  { label: 'Path', text: 'The loop we walk' },
  { label: 'Pond', text: 'Stay back from the edge' },
]

export const Default = defineExample({
  purpose: 'Numbered markers for a picture, each with a short line',
  render: () => <Legend items={PLACES} attach="none" />,
})

export const Attached = defineExample({
  purpose: 'As a panel under a picture, or as a plain list',
  render: () => (
    <div className="flex flex-col gap-3">
      {(Object.keys(ATTACH) as Attach[]).map((attach) => (
        <div key={attach}>
          <Text variant="small">{ATTACH[attach]}</Text>
          {/* Stands for the picture above, with the room an image block leaves under itself */}
          <div aria-hidden="true" className="mb-[var(--figure-gap)] h-16 rounded-xl bg-muted" />
          <Legend attach={attach} label={ATTACH[attach]} items={PLACES} />
        </div>
      ))}
    </div>
  ),
})

/** A chart's legend: swatches in a plain list. */
function chartKey(items: LegendSwatchItem[]) {
  return <Legend marker="swatch" attach="none" items={items} />
}

export const ChartColors = defineExample({
  purpose: 'Chart colors, one for each of the six slots, always beside words',
  render: () =>
    chartKey(
      (Object.entries(SLOTS) as [string, string][]).map(([slot, label]) => ({
        slot: Number(slot) as Slot,
        label,
        text: null,
      })),
    ),
})

export const Hatched = defineExample({
  purpose: 'A striped swatch, so color is not the only clue',
  render: () =>
    chartKey([
      { slot: 1, label: 'Decided', text: 'Solid' },
      { slot: 1, label: 'Proposed', text: 'Striped', pattern: 'hatch' },
    ]),
})

export const Layouts = defineExample({
  purpose: 'Columns by screen width, always one, or two only when the legend itself has room',
  settings: { columns: { kind: 'choice', options: ['auto', 'one', 'fit'], default: 'one' } },
  render: ({ columns }) => <Legend columns={COLUMNS[columns]} attach="none" items={PLACES} />,
})
