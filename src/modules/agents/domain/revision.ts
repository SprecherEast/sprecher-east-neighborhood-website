/**
 * Revising a live item on the owner's word (#1488): his AI tool drafts a revision of a live post or
 * event, the live version stays up, and `publishItem` makes the revision live once he names it.
 * The server can't hear the chat, so these rules keep the tool to the narrowest thing that serves
 * that request: one live item, named by id and its exact live title, with nothing pending on it
 * but a revision these tools drafted, unsaved by anyone since. Pure rules; `cms/tools/draftRevision.ts`
 * and `cms/tools/publishItem.ts` apply them.
 */

import { lastDecision } from '@/platform/lib'

import { isNode, markerOf, placedOf } from './pictures'
import { endsWithDecision, type ItemState, sameTitle } from './publishOnRequest'

/** The start of the decision recorded on every revision drafted on request. */
export const REVISION_PREFIX = 'Revision drafted on request through the AI agent address'

/**
 * The starts of the decisions that keep a revision pending: the revision itself and pictures set
 * on it (`domain/pictures.ts`). Anything else saved after it ends it.
 */
const PENDING_STARTS = [REVISION_PREFIX, 'Pictures set on request', 'Pictures taken out on request']

/** The decision recorded on a revision: who asked through what, when, and which fields changed. */
export const revisionDecision = (
  agentId: number | string,
  at: Date,
  fields: readonly string[],
): string =>
  `${REVISION_PREFIX} (agent account ${agentId}, ${at.toISOString()}): ${fields.join(', ')}.`

/**
 * The decision recorded when the revision goes live. It never starts as a publish on request, so
 * `unpublishItem` never takes a live item back to the review queue because its revision went live.
 */
export const revisionPublishedDecision = (agentId: number | string, at: Date): string =>
  `Revision published on request through the AI agent address (agent account ${agentId}, ${at.toISOString()}).`

/** One answer for every item that can't take a revision, so a reply never says whether an id exists. */
export const NOT_REVISABLE =
  'Nothing was changed: no live item with that id and that exact title can take a revision now. ' +
  'A draft someone else is working on may be waiting on it.'

/** What the rules read about an item: `ItemState`, with its live title and its latest version's status. */
export type RevisionState = ItemState & {
  /** `_status` of the latest version: `published` while nothing is pending on the live item. */
  latestStatus: unknown
  /** The live version's title, the one a visitor reads. */
  liveTitle: unknown
}

/**
 * Whether a live item has a revision pending that these tools drafted and nobody saved since:
 * its latest version is a draft whose newest decision is the revision's (or pictures set on it),
 * written by the latest save. Every save adds a version that carries the record forward, so a
 * save by anyone else ends it; without the version before the latest, that can't be told.
 */
export function hasPendingRevision(item: RevisionState): boolean {
  if (item.liveStatus !== 'published' || item.latestStatus !== 'draft') return false
  if (!item.previousVersionKnown) return false
  const decision = lastDecision(item.publishDecision)
  return (
    PENDING_STARTS.some((start) => decision.startsWith(start)) &&
    !endsWithDecision(item.previousDecision, decision)
  )
}

/**
 * Whether the named item may take a revision: it is live, named by its exact live title, and
 * either nothing is pending on it or only a revision of ours, which the new one builds on.
 */
export function canRevise(item: RevisionState | null, title: string): boolean {
  if (!item || item.liveStatus !== 'published' || !sameTitle(item.liveTitle, title)) return false
  return item.latestStatus === 'published' || hasPendingRevision(item)
}

/** Whether `publishItem` may make the pending revision live, named by the revision's own title. */
export const canPublishRevision = (item: RevisionState | null, title: string): boolean =>
  item !== null && sameTitle(item.title, title) && hasPendingRevision(item)

/**
 * Whether a search or link-preview text should follow a change to the text it came from: it was
 * empty, so the old text stood in for it, or the same as the old text (the SEO tab's Generate
 * button copies it). One staff wrote on purpose is left as it is.
 */
export const followsOld = (stored: unknown, old: unknown): boolean =>
  typeof stored !== 'string' || stored.trim() === '' || sameTitle(old, stored)

type Node = Record<string, unknown>

const words = (name: string) => name.replace(/([A-Z])/g, ' $1').toLowerCase()

/** What a node is that Markdown can't rebuild on its own: a picture or a block, by kind. */
function keepsakeOf(node: Node): string | null {
  const library = markerOf(node) ?? placedOf(node)
  if (library) return `the picture ${library}`
  if (node.type === 'upload') return 'a picture'
  if ((node.type === 'block' || node.type === 'inlineBlock') && isNode(node.fields)) {
    const kind = String(node.fields.blockType ?? 'block')
    return kind === 'mediaBlock' ? 'a picture' : `a ${words(kind)}`
  }
  return null
}

/** Every picture and block in a text, in order, wherever it sits. */
function keepsakesIn(content: unknown): string[] {
  const found: string[] = []
  const walk = (node: unknown) => {
    if (!isNode(node)) return
    const kept = keepsakeOf(node)
    if (kept) found.push(kept)
    if (Array.isArray(node.children)) node.children.forEach(walk)
  }
  if (isNode(content)) walk(content.root)
  return found
}

/**
 * What a new text leaves out of the old one: each picture or block the old text holds more often
 * than the new one. A library picture counts as kept when the new text marks its place with a
 * `[picture: name]` line, which `setPictures` fills again. Text alone is never counted.
 */
export function lostFromText(before: unknown, after: unknown): string[] {
  const left = new Map<string, number>()
  for (const kept of keepsakesIn(after)) left.set(kept, (left.get(kept) ?? 0) + 1)
  return keepsakesIn(before).filter((kept) => {
    const count = left.get(kept) ?? 0
    if (count > 0) left.set(kept, count - 1)
    return count === 0
  })
}
