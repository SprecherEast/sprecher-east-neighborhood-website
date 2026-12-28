import { GitBranch } from 'lucide-react'
import React from 'react'

import { Button } from '@/platform/ui'
import { Card } from '@/platform/ui/Card'
import { CardGrid, CardGridItem } from '@/platform/ui/CardGrid'
import { cn } from '@/platform/ui/cn'
import { SHARED_ROWS_SPACE_4, SUBGRID_FOUR_ROWS } from '@/platform/ui/layoutSizes'
import { HEADER_SCROLL_MARGIN } from '@/platform/ui/scrollMargin'
import { Text } from '@/platform/ui/Text'

import { REPOSITORY } from '../../../scripts/knowledge-map/vocabulary.mjs'

import { githubUrl } from '../map/links'
import type { ShowcaseComponent } from '../shell/showcaseIndex'
import { UsedBy } from './UsedBy'

/** Panels in rows: one column on a phone, two and three as the page's own column grows. Their parts share lines. */
export function PanelGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="@container">
      <CardGrid
        columns="none"
        gap="sm"
        className={cn(SHARED_ROWS_SPACE_4.list, '@lg:grid-cols-2 @4xl:grid-cols-3')}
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

/**
 * One component of the showcase: its preview when it has one, its name with a link to its code, what it is in a line,
 * its configurations and where it is used. The side navigation lands on the panel, which then stands out.
 */
export function ComponentPanel({
  component,
  preview,
}: {
  component: ShowcaseComponent
  preview?: React.ReactNode
}) {
  const { id, name, description, file, usedBy, configurations } = component
  return (
    <CardGridItem className={cn(SUBGRID_FOUR_ROWS, SHARED_ROWS_SPACE_4.item)}>
      <Card
        as="article"
        id={id}
        tabIndex={-1}
        aria-labelledby={`name-of-${id}`}
        variant={preview ? 'elevated' : 'outline'}
        padding="none"
        className={cn(
          SUBGRID_FOUR_ROWS,
          HEADER_SCROLL_MARGIN,
          'target:ring-2 target:ring-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none has-target:ring-2 has-target:ring-ring',
        )}
      >
        <div>
          {preview}
          <div className="flex items-center justify-between gap-2 px-4 pt-3">
            <Text variant="subsection" as="h3" id={`name-of-${id}`} className="min-w-0 break-words">
              {name}
            </Text>
            <Button
              variant="ghost"
              size="icon-sm"
              href={githubUrl(REPOSITORY, file)}
              external
              aria-label={`Open the code of ${name} in GitHub`}
              title="Open the code in GitHub"
              className="-mr-2 shrink-0 text-muted-foreground"
            >
              <GitBranch aria-hidden="true" />
            </Button>
          </div>
        </div>
        <Text variant="small" clamp={3} className="mx-4 mt-1">
          {description}
        </Text>
        <div className="px-3">
          {configurations.length > 0 && (
            <div className="mt-3">
              <Configurations configurations={configurations} />
            </div>
          )}
        </div>
        <UsedBy name={name} files={usedBy} />
      </Card>
    </CardGridItem>
  )
}
