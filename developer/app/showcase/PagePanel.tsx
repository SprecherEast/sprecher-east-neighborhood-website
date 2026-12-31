import React from 'react'

import { Card, CardTitle } from '@/platform/ui/Card'
import { CardGrid, CardGridItem } from '@/platform/ui/CardGrid'
import { cn } from '@/platform/ui/cn'
import { SHARED_ROWS_SPACE_4, SUBGRID_FOUR_ROWS } from '@/platform/ui/layoutSizes'
import { Text } from '@/platform/ui/Text'

import type { ShowcasePage } from '../shell/showcasePages'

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

const count = (many: number, one: string) => `${many} ${one}${many === 1 ? '' : 's'}`

/** What a panel says: a component's name and what it is, or how many smaller ones share the page and their names. */
export function wordsOf({ own, shown }: ShowcasePage, alone: boolean) {
  const examples = shown.reduce((sum, component) => sum + component.examples.length, 0)
  const single = own ?? (shown.length === 1 ? shown[0] : null)
  return {
    title: single?.name ?? count(shown.length, alone ? 'component' : 'smaller component'),
    line: single?.description ?? shown.map(({ name }) => name).join(', '),
    foot: count(examples, 'example'),
  }
}

/** A page of the showcase as a panel that leads to it: a preview, its name, a line on it and how much it shows. */
export function PagePanel({
  page,
  preview,
  alone,
}: {
  page: ShowcasePage
  preview: React.ReactNode
  /** It is its group's only page */
  alone: boolean
}) {
  const { title, line, foot } = wordsOf(page, alone)
  return (
    <CardGridItem className={cn(SUBGRID_FOUR_ROWS, SHARED_ROWS_SPACE_4.item)}>
      <Card as="article" interactive padding="none" className={SUBGRID_FOUR_ROWS}>
        {/* Never wider than the panel, however wide the preview is */}
        <div className="min-w-0">{preview}</div>
        <CardTitle href={page.href} className="px-4 pt-4 break-words">
          {title}
        </CardTitle>
        <Text variant="small" clamp={3} className="mx-4 mt-1 break-words">
          {line}
        </Text>
        <Text variant="small" className="px-4 pt-3 pb-4 font-medium">
          {foot}
        </Text>
      </Card>
    </CardGridItem>
  )
}
