import type { RichTextValue } from '@/platform/lib'

import { type LexicalNode, lexicalRoot, nodesWithin } from '../lexicalTree'
import { FACT_TABS_BLOCK_TYPE } from './blockTypes'
import { type TimelineEntry, toTimelineProps } from './timeline'

/** A timeline as the editor stores it, on its own or in the panel of a fact tab. */
type StoredBlock = {
  blockType?: string
  tabs?: { panel?: StoredBlock[] | null }[]
} & Partial<Parameters<typeof toTimelineProps>[0]>

const TIMELINE_BLOCK_TYPE = 'timeline'

/** The milestones one block holds: a timeline's own, or those of the timelines in its fact tabs. */
function entriesOfBlock(block: StoredBlock): TimelineEntry[] {
  if (block.blockType === TIMELINE_BLOCK_TYPE) {
    return toTimelineProps({ entries: block.entries ?? [] }).entries
  }
  if (block.blockType !== FACT_TABS_BLOCK_TYPE) return []
  return (block.tabs ?? []).flatMap((tab) => (tab.panel ?? []).flatMap(entriesOfBlock))
}

const entriesWithin = (node: LexicalNode): TimelineEntry[] => [
  ...(node.type === 'block' && node.fields ? entriesOfBlock(node.fields as StoredBlock) : []),
  ...nodesWithin(node).flatMap(entriesWithin),
]

/**
 * Every milestone of every timeline in a rich text, in reading order, as the page draws it (#2284):
 * also those inside section tabs and fact tabs.
 */
export function timelineEntriesIn(content: RichTextValue | null | undefined): TimelineEntry[] {
  const root = lexicalRoot(content)
  return root ? entriesWithin(root) : []
}
