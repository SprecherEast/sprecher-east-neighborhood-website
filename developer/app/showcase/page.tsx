import { ArrowDown } from 'lucide-react'
import type { Metadata } from 'next'

import { Card, CardBody, CardTitle } from '@/platform/ui/Card'
import { CardGrid, CardGridItem } from '@/platform/ui/CardGrid'
import { cn } from '@/platform/ui/cn'
import { Link } from '@/platform/ui/Link'
import { HEADER_SCROLL_MARGIN } from '@/platform/ui/scrollMargin'
import { Text } from '@/platform/ui/Text'

import { ComponentCards } from './ComponentCards'
import { GROUPS, groupPath } from './groups'
import { FIRST_SHOWN, MAIN_GROUPS } from './shortList'
import { ShowcaseFrame } from './ShowcaseFrame'

export const metadata: Metadata = { title: 'Component showcase' }

const MAINS = MAIN_GROUPS.flatMap(({ components }) => [...components])
const FIRST = FIRST_SHOWN.flatMap((shown) => MAINS.filter(({ name }) => name === shown))

/**
 * The component showcase (epic #1528): a few main components with settings to try, then a link to
 * each group's own page. A link's id is the group's old address on this page (`/showcase/#headers`).
 */
export default function ShowcasePage() {
  return (
    <ShowcaseFrame
      back={{ href: '/', label: 'Developer home' }}
      title="Main components"
      description="Change the settings under each one and watch it change."
    >
      <Link href="#more" variant="action" icon={<ArrowDown />} className="mb-2">
        More components
      </Link>
      <ComponentCards components={FIRST} />
      <section id="more" aria-label="More components" className={cn('mt-8', HEADER_SCROLL_MARGIN)}>
        <Text variant="section" className="mb-3">
          More components
        </Text>
        <CardGrid columns={4} gap="sm">
          {GROUPS.map(({ id, title, holds }) => (
            <CardGridItem key={id}>
              <div id={id} className={HEADER_SCROLL_MARGIN}>
                <Card interactive padding="none" className="h-full">
                  <CardBody>
                    <CardTitle href={groupPath(id)}>{title}</CardTitle>
                    <Text variant="small">{holds}</Text>
                  </CardBody>
                </Card>
              </div>
            </CardGridItem>
          ))}
        </CardGrid>
      </section>
    </ShowcaseFrame>
  )
}
