import type { ReactNode } from 'react'

import { Card, CardTitle } from '@/platform/ui/Card'
import { CardGrid, CardGridItem } from '@/platform/ui/CardGrid'
import { cn } from '@/platform/ui/cn'
import { Link } from '@/platform/ui/Link'
import { HEADER_SCROLL_MARGIN } from '@/platform/ui/scrollMargin'
import { Text } from '@/platform/ui/Text'

import { Pieces } from './Pieces'
import { type HeaderName, SAMPLES } from './samples'
import { idOf, type MainComponent, type MainName } from './shortList'
import { USED_ON } from './usedOn'

/** The ones that need the whole row on a computer */
const WHOLE_ROW: readonly string[] = ['Form field', 'Page header', 'Accordion'] satisfies MainName[]

/** One component: what can be tried, then its name, what it is for and where the site uses it */
export function ShowcaseCard({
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
    <Card
      id={idOf(name)}
      padding="none"
      className={cn('@container flex h-full flex-col', HEADER_SCROLL_MARGIN)}
    >
      {sample}
      <div className={cn('px-3 pt-3', !pieces && 'pb-3')}>
        <CardTitle as="h2">{name}</CardTitle>
        <Text variant="small">{purpose}</Text>
        <Text variant="small">Used on: {href ? <Link href={href}>{label}</Link> : label}</Text>
        {pieces && <Pieces pieces={pieces} />}
      </div>
    </Card>
  )
}

/** Main components side by side, each with its settings */
export function ComponentCards({
  components,
}: {
  components: readonly (MainComponent & { name: MainName })[]
}) {
  return (
    <CardGrid columns="none" gap="sm" className="grid-cols-1 lg:grid-cols-2">
      {components.map(({ name, purpose, pieces }) => (
        <CardGridItem key={name} className={cn(WHOLE_ROW.includes(name) && 'lg:col-span-2')}>
          <ShowcaseCard name={name} purpose={purpose} pieces={pieces} sample={SAMPLES[name]} />
        </CardGridItem>
      ))}
    </CardGrid>
  )
}
