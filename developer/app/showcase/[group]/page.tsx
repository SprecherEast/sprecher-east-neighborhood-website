import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { CardGrid, CardGridItem } from '@/platform/ui/CardGrid'
import { Link } from '@/platform/ui/Link'

import { ComponentCards, ShowcaseCard } from '../ComponentCards'
import { GROUPS, groupPath } from '../groups'
import { NotListed } from '../NotListed'
import { HEADERS } from '../samples'
import { groupId, MAIN_GROUPS } from '../shortList'
import { ShowcaseFrame } from '../ShowcaseFrame'

type Props = { params: Promise<{ group: string }> }

/** Only the groups below have a page; any other address is the 404 page */
export const dynamicParams = false
export const generateStaticParams = () => GROUPS.map(({ id }) => ({ group: id }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { group } = await params
  return { title: GROUPS.find(({ id }) => id === group)?.title }
}

function GroupContents({ id }: { id: string }) {
  const main = MAIN_GROUPS.find(({ title }) => groupId(title) === id)
  if (main) return <ComponentCards components={main.components} />
  if (id === groupId('Headers')) {
    return (
      <CardGrid columns="none" gap="sm" className="grid-cols-1">
        {HEADERS.map((header) => (
          <CardGridItem key={header.name}>
            <ShowcaseCard {...header} />
          </CardGridItem>
        ))}
      </CardGrid>
    )
  }
  return <NotListed />
}

/** One group of the showcase, with a way to the others */
export default async function ShowcaseGroupPage({ params }: Props) {
  const { group } = await params
  const shown = GROUPS.find(({ id }) => id === group)
  if (!shown) notFound()
  return (
    <ShowcaseFrame
      back={{ href: '/showcase/', label: 'Component showcase' }}
      title={shown.title}
      description={shown.description}
    >
      <GroupContents id={shown.id} />
      <nav aria-label="Groups" className="mt-8">
        <ul role="list" className="flex flex-wrap gap-x-5">
          {GROUPS.map(({ id, title }) => (
            <li key={id}>
              <Link href={groupPath(id)} variant="muted" current={id === shown.id}>
                {title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </ShowcaseFrame>
  )
}
