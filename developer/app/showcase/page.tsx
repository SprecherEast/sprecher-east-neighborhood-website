import type { Metadata } from 'next'

import { Card } from '@/platform/ui/Card'
import { PageHeader } from '@/platform/ui/PageHeader'
import { HEADER_SCROLL_MARGIN } from '@/platform/ui/scrollMargin'
import { Text } from '@/platform/ui/Text'
import { cn } from '@/platform/ui/cn'

import { readShowcase } from '../shell/showcaseIndex'

export const metadata: Metadata = { title: 'Component showcase' }

// Where a link in the side navigation lands: it takes focus, so the Tab key goes on from there
const LANDING = cn(
  HEADER_SCROLL_MARGIN,
  'rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring',
)
const usesText = (uses: number) => `Used in ${uses} file${uses === 1 ? '' : 's'}`

/**
 * The component showcase: every shared component by group, with its configurations, each at an address of its own for
 * the side navigation to land on. The list is what the generated index holds; its panels with live examples come with
 * #1533 and #1534.
 */
export default function ShowcasePage() {
  const groups = readShowcase(process.cwd())
  return (
    <>
      <PageHeader
        variant="compact"
        // The title is 36 px tall and the search box beside it 44: this puts them on one line
        className="lg:pt-1"
        title="Component showcase"
        description="Every shared piece of the site, by group. Live examples are on their way."
      />
      <div className="space-y-12">
        {groups.map((group) => (
          <section key={group.id} aria-labelledby={group.id}>
            <Text variant="section" id={group.id} className="mb-4">
              {group.title}
            </Text>
            <Card padding="none">
              <ul role="list" className="divide-y divide-border">
                {group.components.map((component) => (
                  <li key={component.id} className="px-6 py-4">
                    <div className="flex items-baseline justify-between gap-4">
                      <h3
                        id={component.id}
                        tabIndex={-1}
                        className={cn('min-w-0 font-semibold break-words', LANDING)}
                      >
                        {component.name}
                      </h3>
                      <Text variant="small" as="span" className="shrink-0 tabular-nums">
                        {usesText(component.uses)}
                      </Text>
                    </div>
                    {component.configurations.length > 0 && (
                      <dl className="mt-4 space-y-3 border-l-2 border-border pl-4">
                        {component.configurations.map((configuration) => (
                          <div key={configuration.id}>
                            <dt
                              id={configuration.id}
                              tabIndex={-1}
                              className={cn('text-sm font-medium', LANDING)}
                            >
                              {configuration.title}
                            </dt>
                            <dd>
                              <Text variant="small">{configuration.purpose}</Text>
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        ))}
      </div>
    </>
  )
}
