import type { Metadata } from 'next'

import { Link } from '@/platform/ui'
import { Disclosure } from '@/platform/ui/Disclosure'
import { PageHeader } from '@/platform/ui/PageHeader'
import { HEADER_SCROLL_MARGIN } from '@/platform/ui/scrollMargin'
import { Text } from '@/platform/ui/Text'
import { cn } from '@/platform/ui/cn'

import { readShowcase, type ShowcaseGroup } from '../shell/showcaseIndex'
import { pagesOf } from '../shell/showcasePages'
import { drawAll, type Drawings } from './drawn'
import { PagePanel, PanelGrid } from './PagePanel'
import { previewOf } from './Preview'

export const metadata: Metadata = { title: 'Component showcase' }

/** A group's pages that have something to show. */
const shownPages = (group: ShowcaseGroup) => pagesOf(group).filter(({ shown }) => shown.length > 0)

/** Those pages, each as a panel; nothing while there are none. */
function Group({ group, previews }: { group: ShowcaseGroup; previews: Drawings }) {
  const pages = shownPages(group)
  if (pages.length === 0) return null
  return (
    <section aria-labelledby={group.id}>
      <Text variant="section" id={group.id} className={cn('mb-4', HEADER_SCROLL_MARGIN)}>
        {group.title}
      </Text>
      <PanelGrid>
        {pages.map((page) => (
          <PagePanel
            key={page.slug}
            page={page}
            preview={previews.get(page.slug)}
            alone={pages.length === 1}
          />
        ))}
      </PanelGrid>
    </section>
  )
}

/** The components that have no example yet, said once and kept closed: their names, by group. */
function Waiting({ groups }: { groups: ShowcaseGroup[] }) {
  const waiting = groups.flatMap(({ slug, title, components }) => {
    const without = components.filter(({ examples }) => examples.length === 0)
    return without.length > 0 ? [{ slug, title, components: without }] : []
  })
  const total = waiting.reduce((sum, { components }) => sum + components.length, 0)
  if (total === 0) return null
  return (
    <Disclosure variant="card" summary={`${total} components have no example yet`}>
      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {waiting.map(({ slug, title, components }) => (
          <div key={slug}>
            <dt className="font-semibold text-foreground">{title}</dt>
            {components.map(({ id, name, href }) => (
              <dd key={id}>
                <Link href={href} variant="muted">
                  {name}
                </Link>
              </dd>
            ))}
          </div>
        ))}
      </dl>
    </Disclosure>
  )
}

/**
 * The component showcase (#1533, #1534): a panel for each of its pages, by group. A component with a lot to show has a
 * page of its own; the smaller ones of a group share one.
 */
export default async function ShowcasePage() {
  const groups = readShowcase(process.cwd())
  const previews = await drawAll(
    // Its first component's first example, the most typical one
    groups.flatMap(shownPages).map(({ slug, shown }) => [slug, previewOf(shown[0].examples[0])]),
  )
  return (
    <>
      <PageHeader
        variant="compact"
        // The title is 36 px tall and the search box beside it 44: this puts them on one line
        className="lg:pt-1"
        title="Component showcase"
        description="Every shared piece of the site. Open one to see all it can do, and try it."
      />
      <div className="space-y-12">
        {groups.map((group) => (
          <Group key={group.id} group={group} previews={previews} />
        ))}
        <Waiting groups={groups} />
      </div>
    </>
  )
}
