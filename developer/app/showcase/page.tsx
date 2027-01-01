import { ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { Card, CardTitle } from '@/platform/ui/Card'
import { CardGrid, CardGridItem } from '@/platform/ui/CardGrid'
import { cn } from '@/platform/ui/cn'
import { Disclosure } from '@/platform/ui/Disclosure'
import { Link } from '@/platform/ui/Link'
import { PageHeader } from '@/platform/ui/PageHeader'
import { HEADER_SCROLL_MARGIN } from '@/platform/ui/scrollMargin'
import { Text } from '@/platform/ui/Text'

import { ThemeToggle } from '../shell/ThemeToggle.client'
import { HEADERS, type HeaderName, SAMPLES } from './samples'
import {
  type ChangeGroup,
  countPieces,
  groupId,
  MAIN_GROUPS,
  type MainComponent,
  type MainName,
  NOT_LISTED,
} from './shortList'
import { USED_ON } from './usedOn'

export const metadata: Metadata = { title: 'Component showcase' }

const MAINS: readonly MainComponent[] = MAIN_GROUPS.flatMap(({ components }) => [...components])
const INSIDE = countPieces(MAINS)
const OTHERS = countPieces(NOT_LISTED.flatMap(({ changes }) => [...changes]))
const GROUPS = [...MAIN_GROUPS.map(({ title }) => title), 'Headers', 'Not on the list']

/** The ones that need the whole row on a computer */
const WHOLE_ROW: readonly string[] = ['Form field', 'Page header', 'Accordion'] satisfies MainName[]

/** How many pieces an entry holds, opening to their names */
function Pieces({ pieces }: { pieces: readonly string[] }) {
  return (
    <Disclosure
      variant="link"
      summary={`${pieces.length} ${pieces.length === 1 ? 'piece' : 'pieces'}`}
    >
      <Text variant="small">{pieces.join(', ')}</Text>
    </Disclosure>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section id={groupId(title)} aria-label={title} className={HEADER_SCROLL_MARGIN}>
      <Text variant="section" className="mb-3">
        {title}
      </Text>
      {children}
    </section>
  )
}

/** One component: what can be tried, then its name, what it is for and where the site uses it */
function ShowcaseCard({
  name,
  purpose,
  sample,
  pieces,
}: {
  name: MainName | HeaderName
  purpose: string
  sample: ReactNode
  pieces?: readonly string[]
}) {
  const { label, href } = USED_ON[name]
  return (
    <Card padding="none" className="@container flex h-full flex-col">
      {sample}
      <div className={cn('px-3 pt-3', !pieces && 'pb-3')}>
        <CardTitle as="h3">{name}</CardTitle>
        <Text variant="small">{purpose}</Text>
        <Text variant="small">Used on: {href ? <Link href={href}>{label}</Link> : label}</Text>
        {pieces && <Pieces pieces={pieces} />}
      </div>
    </Card>
  )
}

function ChangeCard({ title, changes }: ChangeGroup) {
  return (
    <Card>
      <CardTitle as="h3">{title}</CardTitle>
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

/**
 * The component showcase (epic #1528): the main components with controls to try them, headers made
 * from them, and the pieces that are not on the list.
 */
export default function ShowcasePage() {
  return (
    <div className="py-6">
      <div className="container flex items-center justify-between">
        <Link href="/" variant="action" icon={<ArrowLeft />}>
          Developer home
        </Link>
        <ThemeToggle />
      </div>
      <div className="container">
        <PageHeader
          variant="compact"
          title={`${MAINS.length} main components`}
          description="Change the settings under each one and watch it change."
          className="mb-2"
        />
      </div>
      <nav aria-label="Groups" className="container mb-4">
        <ul role="list" className="flex flex-wrap gap-x-5">
          {GROUPS.map((title) => (
            <li key={title}>
              <Link href={`#${groupId(title)}`} variant="action" size="sm">
                {title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="container flex flex-col gap-8">
        {MAIN_GROUPS.map(({ title, components }) => (
          <Group key={title} title={title}>
            <CardGrid columns="none" gap="sm" className="grid-cols-1 lg:grid-cols-2">
              {components.map(({ name, purpose, pieces }) => (
                <CardGridItem
                  key={name}
                  className={cn(WHOLE_ROW.includes(name) && 'lg:col-span-2')}
                >
                  <ShowcaseCard
                    name={name}
                    purpose={purpose}
                    pieces={pieces}
                    sample={SAMPLES[name]}
                  />
                </CardGridItem>
              ))}
            </CardGrid>
          </Group>
        ))}
        <Group title="Headers">
          <CardGrid columns="none" gap="sm" className="grid-cols-1">
            {HEADERS.map((header) => (
              <CardGridItem key={header.name}>
                <ShowcaseCard {...header} />
              </CardGridItem>
            ))}
          </CardGrid>
        </Group>
        <Group title="Not on the list">
          <Text variant="small" className="mb-3">
            {`The kit has ${INSIDE + OTHERS} pieces. ${INSIDE} sit inside the ${MAINS.length} above, and the other ${OTHERS} are here with what could happen to them. Nothing has changed yet.`}
          </Text>
          <CardGrid columns={3} gap="sm">
            {NOT_LISTED.map((group) => (
              <CardGridItem key={group.title}>
                <ChangeCard {...group} />
              </CardGridItem>
            ))}
          </CardGrid>
        </Group>
      </div>
    </div>
  )
}
