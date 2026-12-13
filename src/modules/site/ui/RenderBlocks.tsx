import React, { type ComponentType, type ReactNode } from 'react'

import type { SectionBlockProps } from '../domain/blocks'
import type { AnyBlock } from '../domain/page'
import { SectionBlock } from './SectionBlock'

/**
 * Where a block is drawn: its own band of the page, or a cell of a section block, which owns the
 * space around it (#884).
 */
type Placement = 'section' | 'inline'

/** What every block's component is told besides the block itself */
type BlockPlacement = { disableInnerContainer?: boolean; placement?: Placement }

/**
 * The component that draws each page-builder block type of `Block` (a page's layout block, as
 * `domain/page.ts` types it), given the block as the layout holds it: site's own blocks as plain
 * props, the others as stored (0013). Blocks come from several modules (the form from contact, the
 * post list and top issues from news, the "this week" strip from events), so the block registry
 * in `src/app/` supplies the map and `RenderBlocks` imports none of them (0008). A block type with
 * no component in the registry fails `tsc` there.
 */
export type PageBlockComponents<Block extends AnyBlock> = {
  [T in Exclude<Block['blockType'], 'section'>]: ComponentType<
    Extract<Block, { blockType: T }> & BlockPlacement
  >
}

/** A section: its items hold blocks of the page's own kind */
type Section<Block> = SectionBlockProps<Block> & { blockType: 'section' }

function isSection<Block extends AnyBlock>(block: Block): block is Block & Section<Block> {
  return block.blockType === 'section'
}

/** The registry's component for a block's type: its own entry only, never an inherited key */
function componentFor<Block extends AnyBlock>(
  components: PageBlockComponents<Block>,
  block: Block,
): ComponentType<Block & BlockPlacement> | undefined {
  const registry: Readonly<Record<string, unknown>> = components
  if (!Object.hasOwn(registry, block.blockType)) return undefined
  // The mapped type keys each component by the block type it draws, so this one takes `block`
  return registry[block.blockType] as ComponentType<Block & BlockPlacement>
}

/**
 * One block with its component, found by its type in `components`; a type with none (old data
 * may hold a block type that no longer exists) draws nothing.
 */
function renderBlock<Block extends AnyBlock>(
  block: Block,
  components: PageBlockComponents<Block>,
  placement: Placement = 'section',
): ReactNode {
  if (isSection(block)) {
    // The section draws its items' blocks with the page's own components, as cells
    return (
      <SectionBlock
        items={block.items.map(({ blocks, ...layout }) => ({
          ...layout,
          children: blocks.map((inner, index) => (
            <div key={index}>{renderBlock(inner, components, 'inline')}</div>
          )),
        }))}
      />
    )
  }
  const Component = componentFor(components, block)
  return Component ? <Component {...block} disableInnerContainer placement={placement} /> : null
}

/** A page's layout: each block in order, drawn by its component from `components`. */
export function RenderBlocks<Block extends AnyBlock>({
  blocks,
  components,
}: {
  blocks: Block[]
  components: PageBlockComponents<Block>
}): ReactNode {
  if (!Array.isArray(blocks) || blocks.length === 0) return null

  return (
    <>
      {blocks.map((block, index) => {
        const rendered = renderBlock(block, components)
        return rendered ? <div key={index}>{rendered}</div> : null
      })}
    </>
  )
}
