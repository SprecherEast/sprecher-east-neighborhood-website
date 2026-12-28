import { Card, CardTitle } from './Card'
import { CardGrid, CardGridItem, type CardGridProps } from './CardGrid'
import { defineExample } from './example'
import { Text } from './Text'

type Columns = NonNullable<CardGridProps['columns']>
type Gap = NonNullable<CardGridProps['gap']>

// `Record`s over the grid's choices: one added to `CardGrid` fails the type-check until listed
const COLUMNS: Record<`${Columns}`, Columns> = { '2': 2, '3': 3, '4': 4, none: 'none' }
const GAPS: Record<Gap, string> = { sm: 'Small gap', md: 'Medium gap, the usual' }

const PLACES = ['Parks', 'Library', 'Schools', 'Trails']

/** One cell for each place: a card with its name. */
function placeCards() {
  return PLACES.map((place) => (
    <CardGridItem key={place}>
      <Card padding="sm">
        <CardTitle>{place}</CardTitle>
      </Card>
    </CardGridItem>
  ))
}

export const Default = defineExample({
  purpose: 'One column on a phone, two from a tablet up; a list by default',
  of: ['CardGrid', 'CardGridItem'],
  render: () => (
    <CardGrid columns={2} gap="sm">
      {placeCards()}
    </CardGrid>
  ),
})

export const Columns = defineExample({
  purpose:
    'Columns on wide screens, three unless set; with "none" the caller sets them, here by the room',
  settings: { columns: { kind: 'choice', options: ['2', '3', '4', 'none'], default: '3' } },
  render: ({ columns }) => (
    <div className="@container">
      <CardGrid
        columns={COLUMNS[columns]}
        className={columns === 'none' ? '@lg:grid-cols-2' : undefined}
      >
        {placeCards()}
      </CardGrid>
    </div>
  ),
})

export const Gaps = defineExample({
  purpose: 'The room between cards',
  render: () => (
    <div className="flex flex-col gap-6">
      {(Object.keys(GAPS) as Gap[]).map((gap) => (
        <div key={gap} className="flex flex-col gap-2">
          <Text variant="small">{GAPS[gap]}</Text>
          <CardGrid columns={2} gap={gap}>
            {placeCards()}
          </CardGrid>
        </div>
      ))}
    </div>
  ),
})

export const PlainBoxes = defineExample({
  purpose: 'Plain boxes instead of a list, for cards that are not a set of like items',
  of: ['CardGrid', 'CardGridItem'],
  render: () => (
    <CardGrid as="div" columns={2} gap="sm">
      <CardGridItem as="div">
        <Card variant="muted" padding="sm">
          A short welcome
        </Card>
      </CardGridItem>
      <CardGridItem as="div">
        <Card variant="tinted" padding="sm">
          A box to get in touch
        </Card>
      </CardGridItem>
    </CardGrid>
  ),
})
