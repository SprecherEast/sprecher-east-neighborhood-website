import type { Metadata } from 'next'
import type React from 'react'

import { cn } from '@/platform/ui/cn'
import { HEADER_SCROLL_MARGIN } from '@/platform/ui/scrollMargin'
import { PageHeader } from '@/platform/ui/PageHeader'
import { Text } from '@/platform/ui/Text'

import { readShowcase, type ShowcaseGroup } from '../shell/showcaseIndex'
import { ComponentPanel, PanelGrid, WaitingPanel } from './ComponentPanel'
import { previewOf } from './Preview'

/** The drawn preview of each component that has one, by the component's id. */
type Previews = ReadonlyMap<string, React.ReactNode>

export const metadata: Metadata = { title: 'Component showcase' }

/** A group's panels: the components with a preview first, then the ones that wait for theirs, which is said once. */
function Group({ group, previews }: { group: ShowcaseGroup; previews: Previews }) {
  const { id, title, components } = group
  const shown = components.filter((component) => previews.has(component.id))
  const waiting = components.filter((component) => !previews.has(component.id))
  return (
    <section aria-labelledby={id}>
      <Text variant="section" id={id} className={cn('mb-4', HEADER_SCROLL_MARGIN)}>
        {title}
      </Text>
      {shown.length > 0 && (
        <PanelGrid>
          {shown.map((component) => (
            <ComponentPanel
              key={component.id}
              component={component}
              preview={previews.get(component.id)}
            />
          ))}
        </PanelGrid>
      )}
      {waiting.length > 0 && (
        <>
          <Text variant="small" className={cn('mb-3', shown.length > 0 && 'mt-6')}>
            {waiting.length} not in the showcase yet
          </Text>
          <PanelGrid rowsOnPhone>
            {waiting.map((component) => (
              <WaitingPanel key={component.id} component={component} />
            ))}
          </PanelGrid>
        </>
      )}
    </section>
  )
}

/**
 * The component showcase (#1533): every shared component of the generated index, by group, each in a panel of its own.
 * A component's page, with every configuration drawn, comes with #1534.
 */
export default async function ShowcasePage() {
  const groups = readShowcase(process.cwd())
  const components = groups.flatMap((group) => group.components)
  const drawn = components.flatMap(({ id, preview }) =>
    preview ? [previewOf(preview).then((node) => [id, node] as const)] : [],
  )
  const previews: Previews = new Map(await Promise.all(drawn))
  return (
    <>
      <PageHeader
        variant="compact"
        // The title is 36 px tall and the search box beside it 44: this puts them on one line
        className="lg:pt-1"
        title="Component showcase"
        description={`Every shared piece of the site, by group. ${previews.size} of ${components.length} have a live preview so far.`}
      />
      <div className="space-y-12">
        {groups.map((group) => (
          <Group key={group.id} group={group} previews={previews} />
        ))}
      </div>
    </>
  )
}
