import { Card, CardTitle } from '@/platform/ui/Card'
import { CardGrid, CardGridItem } from '@/platform/ui/CardGrid'
import { Text } from '@/platform/ui/Text'

import { type ChangeGroup, NOT_LISTED } from './offList'
import { Pieces } from './Pieces'
import { countPieces, MAIN_COMPONENTS } from './shortList'

const INSIDE = countPieces(MAIN_COMPONENTS)
const OTHERS = countPieces(NOT_LISTED.flatMap(({ changes }) => [...changes]))

function ChangeCard({ title, changes }: ChangeGroup) {
  return (
    <Card>
      <CardTitle as="h2">{title}</CardTitle>
      <ul role="list" className="mt-4 divide-y divide-border">
        {changes.map(({ what, where, pieces }) => (
          <li key={what} className="py-3">
            <Text variant="label" as="p">
              {what}
            </Text>
            <Text variant="small">{where}</Text>
            <Pieces pieces={pieces} />
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** The pieces outside the main components, with what could happen to them */
export function NotListed() {
  return (
    <>
      <Text variant="small" className="mb-3">
        {`The kit has ${INSIDE + OTHERS} pieces. ${INSIDE} sit inside the ${MAIN_COMPONENTS.length} main components, and the other ${OTHERS} are here with what could happen to them. Nothing has changed yet.`}
      </Text>
      <CardGrid columns={3} gap="sm">
        {NOT_LISTED.map((group) => (
          <CardGridItem key={group.title}>
            <ChangeCard {...group} />
          </CardGridItem>
        ))}
      </CardGrid>
    </>
  )
}
