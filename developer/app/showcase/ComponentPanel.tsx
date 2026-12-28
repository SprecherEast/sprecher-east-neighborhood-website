import { ExternalLink } from 'lucide-react'
import React from 'react'

import { Link } from '@/platform/ui'
import { Card } from '@/platform/ui/Card'
import { CardGrid, CardGridItem } from '@/platform/ui/CardGrid'
import { cn } from '@/platform/ui/cn'
import {
  SHARED_ROWS_SPACE_4,
  SUBGRID_FOUR_ROWS,
  SUBGRID_THREE_ROWS,
} from '@/platform/ui/layoutSizes'
import { HEADER_SCROLL_MARGIN } from '@/platform/ui/scrollMargin'
import { Text } from '@/platform/ui/Text'

import { REPOSITORY } from '../../../scripts/knowledge-map/vocabulary.mjs'

import { githubUrl } from '../map/links'
import type { ShowcaseComponent } from '../shell/showcaseIndex'
import { UsedBy } from './UsedBy.client'

/** Panels in rows: one column on a phone, two and three as the page's own column grows. Their parts share lines. */
export function PanelGrid({
  rowsOnPhone,
  children,
}: {
  rowsOnPhone?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="@container">
      <CardGrid
        columns="none"
        gap="sm"
        className={cn(
          SHARED_ROWS_SPACE_4.list,
          '@lg:grid-cols-2 @4xl:grid-cols-3',
          rowsOnPhone && '@max-lg:mb-0 @max-lg:border-t @max-lg:border-border',
        )}
      >
        {children}
      </CardGrid>
    </div>
  )
}

/** The names of a component's configurations, each a place the side navigation lands on. */
function Configurations({ configurations }: Pick<ShowcaseComponent, 'configurations'>) {
  return (
    <ul role="list" className="flex flex-wrap gap-x-1 text-sm text-muted-foreground">
      {configurations.map(({ id, title }) => (
        <li
          key={id}
          id={id}
          tabIndex={-1}
          // The scroll margin leaves room for the header and the panel's preview and name above the list
          className="scroll-mt-96 rounded-sm px-1 target:bg-primary/10 target:text-primary-strong focus-visible:outline-2 focus-visible:outline-ring"
        >
          {title}
        </li>
      ))}
    </ul>
  )
}

// Where the side navigation lands: the panel stands out, and takes focus so the Tab key goes on from it
const LANDING = cn(
  HEADER_SCROLL_MARGIN,
  'target:ring-2 target:ring-ring has-target:ring-2 has-target:ring-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
)

/** The foot of a panel: where the component is used, and its code. */
function PanelFoot({ name, file, usedBy }: Pick<ShowcaseComponent, 'name' | 'file' | 'usedBy'>) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-2">
      <UsedBy name={name} files={usedBy} />
      <Link
        href={githubUrl(REPOSITORY, file)}
        external
        variant="muted"
        icon={<ExternalLink aria-hidden="true" />}
        iconPosition="end"
        title={`See the code of ${name} on GitHub`}
        className="min-w-11 justify-end"
      >
        <span className="in-data-waiting:@max-lg:sr-only">Code</span>{' '}
        <span className="sr-only">of {name} on GitHub</span>
      </Link>
    </div>
  )
}

/** A component with a preview: the preview, its name, what it is in a line, its configurations and its foot. */
export function ComponentPanel({
  component,
  preview,
}: {
  component: ShowcaseComponent
  preview: React.ReactNode
}) {
  const { id, name, description, configurations } = component
  return (
    <CardGridItem className={cn(SUBGRID_FOUR_ROWS, SHARED_ROWS_SPACE_4.item)}>
      <Card
        as="article"
        id={id}
        tabIndex={-1}
        aria-labelledby={`name-of-${id}`}
        padding="none"
        className={cn(SUBGRID_FOUR_ROWS, LANDING)}
      >
        {/* Never wider than the panel, however wide the preview is */}
        <div className="min-w-0">
          {preview}
          <Text variant="subsection" as="h3" id={`name-of-${id}`} className="px-4 pt-4 break-words">
            {name}
          </Text>
        </div>
        <Text variant="small" clamp={3} className="mx-4 mt-1">
          {description}
        </Text>
        <div className="mt-3 px-3">
          <Configurations configurations={configurations} />
        </div>
        <div className="px-4 pt-2 pb-2">
          <PanelFoot {...component} />
        </div>
      </Card>
    </CardGridItem>
  )
}

/**
 * A component that has no examples yet: the same panel without a preview, and on a phone one compact row with its name,
 * its use count and the link to its code.
 */
export function WaitingPanel({ component }: { component: ShowcaseComponent }) {
  const { id, name, description } = component
  return (
    <CardGridItem
      className={cn(SUBGRID_THREE_ROWS, SHARED_ROWS_SPACE_4.item, '@max-lg:mb-0 @max-lg:block')}
    >
      <Card
        as="article"
        id={id}
        tabIndex={-1}
        aria-labelledby={`name-of-${id}`}
        data-waiting
        variant="outline"
        padding="none"
        className={cn(
          SUBGRID_THREE_ROWS,
          LANDING,
          'px-4 pt-4 pb-2 @max-lg:flex @max-lg:flex-row @max-lg:items-center @max-lg:gap-2 @max-lg:rounded-none @max-lg:border-0 @max-lg:border-b @max-lg:p-0',
        )}
      >
        <Text
          variant="subsection"
          as="h3"
          id={`name-of-${id}`}
          className="min-w-0 break-words @max-lg:flex-1 @max-lg:text-base"
        >
          {name}
        </Text>
        <Text variant="small" clamp={3} className="mt-1 @max-lg:hidden">
          {description}
        </Text>
        <div className="pt-1 @max-lg:pt-0">
          <PanelFoot {...component} />
        </div>
      </Card>
    </CardGridItem>
  )
}
