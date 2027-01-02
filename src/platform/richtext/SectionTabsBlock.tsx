import React from 'react'

import type { RichTextValue } from '@/platform/lib'
import { cn } from '@/platform/ui/cn'
import type { SectionTabsBlock as StoredSectionTabs } from '@/payload-types'

import { PICTURE_ROW_COLUMNS } from '@/platform/ui/layoutSizes'

import { SectionTabs } from './editorial/SectionTabs'
import { pairsFigureWithBlock, toSectionTabsProps } from './editorial/sectionTabs'
import { RichText, type RichTextBlocks } from './RichText'

/*
 * How a tab's content sits in its panel. The panel's own padding is the only space around it, so the
 * first and last block lose their outer margin, which a flow-root box does not collapse. A
 * picture floats right from `md` (the shared `Figure`): text wraps beside it, and every other
 * block (a key, a timeline, a row of cards) is a box of its own that takes the room left beside the
 * picture, instead of running under it, as `ArticlePage` does for the article's picture.
 */
const PANEL_CONTENT =
  '[&>:first-child]:mt-0 [&>:last-child]:mb-0 md:[&>:not(p,h3,h4,ul,ol,figure)]:flow-root'

/*
 * A picture directly followed by a block (`pairsFigureWithBlock`) is one row of two columns, the
 * block on the left and the picture on the right at the article picture's width (half on a tablet,
 * a third from `lg`), as tall as each other: a key then fills its box down to the picture's
 * caption, and a picture never leaves blank room beside a shorter block. Everything else in the
 * panel takes the full width above or below the row.
 */
const PANEL_FIGURE_ROW = `md:grid md:grid-flow-dense ${PICTURE_ROW_COLUMNS} md:gap-x-6 md:[&>*]:col-span-full md:[&>figure]:col-span-1 md:[&>figure]:col-start-2 md:[&>figure]:m-0 md:[&>figure]:w-full md:[&>figure+*]:col-span-1 md:[&>figure+*]:col-start-1 md:[&>figure+*]:my-0`

/**
 * The editor's "Section tabs" block (#1333): each tab's content is rich text of its own, drawn by
 * `RichText` with the same block renderers as the article (passed in, so this imports no block,
 * #135) and the article's heading ids (`anchorSource`), so the page menu's links reach a heading in
 * any tab. `published` is the article's own day, so a timeline in a tab keeps its labels up to date.
 */
export function SectionTabsBlock({
  className,
  blocks,
  anchorSource,
  published,
  ...stored
}: Partial<StoredSectionTabs> & {
  className?: string
  blocks: RichTextBlocks
  anchorSource?: RichTextValue
  published?: string
}) {
  const { tabs } = toSectionTabsProps(stored)
  return (
    <SectionTabs
      className={className}
      tabs={tabs.map(({ label, panel }) => ({
        label,
        content: (
          <RichText
            data={panel}
            blocks={blocks}
            anchorSource={anchorSource ?? panel}
            published={published}
            enableGutter={false}
            className={cn(PANEL_CONTENT, pairsFigureWithBlock(panel) && PANEL_FIGURE_ROW)}
          />
        ),
      }))}
    />
  )
}
