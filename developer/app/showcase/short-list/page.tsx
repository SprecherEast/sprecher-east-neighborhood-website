import type { Metadata } from 'next'

import { Badge } from '@/platform/ui/Badge'
import { Card, CardBody, CardTitle } from '@/platform/ui/Card'
import { CardGrid, CardGridItem } from '@/platform/ui/CardGrid'
import { Disclosure } from '@/platform/ui/Disclosure'
import { PAGE_SHELL } from '@/platform/ui/layoutSizes'
import { PageHeader } from '@/platform/ui/PageHeader'
import { Text } from '@/platform/ui/Text'

import { SAMPLES } from './samples'
import {
  type ChangeGroup,
  NOT_LISTED,
  countPieces,
  MAIN_GROUPS,
  type MainComponent,
  type MainName,
} from './shortList'

export const metadata: Metadata = { title: 'Short list of components' }

const MAINS: readonly MainComponent[] = MAIN_GROUPS.flatMap(({ components }) => [...components])
const INSIDE = countPieces(MAINS)
const OTHERS = countPieces(NOT_LISTED.flatMap(({ changes }) => [...changes]))

const plural = (count: number) => `${count} ${count === 1 ? 'piece' : 'pieces'}`

function MainCard({ name, purpose, pieces }: MainComponent) {
  return (
    <Card padding="none">
      {/* A still picture of the real component: `inert` takes it out of the tab order and the reading order */}
      <div
        inert
        data-sample
        className="flex h-36 items-center justify-center overflow-hidden border-b border-border bg-background p-4"
      >
        {SAMPLES[name as MainName]}
      </div>
      <CardBody>
        <CardTitle as="h3">{name}</CardTitle>
        <Text variant="small">{purpose}</Text>
        <Disclosure variant="link" summary={plural(pieces.length)}>
          <Text variant="small">{pieces.join(', ')}</Text>
        </Disclosure>
      </CardBody>
    </Card>
  )
}

function ChangeCard({ title, changes }: ChangeGroup) {
  return (
    <Card>
      <CardTitle as="h3">{title}</CardTitle>
      <ul role="list" className="mt-4 divide-y divide-border">
        {changes.map(({ what, where, pieces }) => (
          <li key={what} className="flex items-center justify-between gap-4 py-3">
            <div>
              <Text variant="label" as="p">
                {what}
              </Text>
              <Text variant="small">{where}</Text>
            </div>
            <Badge variant="neutral" className="shrink-0">
              {plural(pieces.length)}
            </Badge>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** The proposed short list of components (epic #1528), to look at and decide on. */
export default function ShortListPage() {
  return (
    <div className={PAGE_SHELL}>
      <PageHeader
        eyebrow="Component showcase"
        title={`${MAINS.length} main components`}
        description={`The kit has ${INSIDE + OTHERS} pieces. ${INSIDE} sit inside these ${MAINS.length}, and the other ${OTHERS} are at the end. This is a proposal: nothing has changed yet.`}
        backLink={{ href: '/showcase/', label: 'Component showcase' }}
      />
      <div className="container flex flex-col gap-12">
        {MAIN_GROUPS.map(({ title, components }) => (
          <section key={title} aria-label={title}>
            <Text variant="section" className="mb-4">
              {title}
            </Text>
            <CardGrid columns={4} gap="sm">
              {components.map((component) => (
                <CardGridItem key={component.name}>
                  <MainCard {...component} />
                </CardGridItem>
              ))}
            </CardGrid>
          </section>
        ))}
        <section aria-label="Not on the list">
          <Text variant="section" className="mb-4">
            Not on the list
          </Text>
          <CardGrid columns={3} gap="sm">
            {NOT_LISTED.map((group) => (
              <CardGridItem key={group.title}>
                <ChangeCard {...group} />
              </CardGridItem>
            ))}
          </CardGrid>
        </section>
      </div>
    </div>
  )
}
