import { Card, CardTitle } from '@/platform/ui/Card'
import { CardGrid, CardGridItem } from '@/platform/ui/CardGrid'
import { Text } from '@/platform/ui/Text'

import { Pieces } from './Pieces'
import { type ChangeGroup, countPieces, MAIN_GROUPS, NOT_LISTED } from './shortList'

const MAINS = MAIN_GROUPS.flatMap(({ components }) => [...components])
const INSIDE = countPieces(MAINS)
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
        {`The kit has ${INSIDE + OTHERS} pieces. ${INSIDE} sit inside the ${MAINS.length} main components, and the other ${OTHERS} are here with what could happen to them. Nothing has changed yet.`}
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
