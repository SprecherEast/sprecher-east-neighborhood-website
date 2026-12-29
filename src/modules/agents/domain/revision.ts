/**
 * Revising a live item on the owner's word (#1488): his AI tool drafts a revision of a live post or
 * event, the live version stays up, and `publishItem` makes the revision live on his word or his standing
 * permission (decision 0032).
 * The server can't hear the chat, so these rules keep the tool to the narrowest thing that serves
 * that request: one live item, named by id and its exact live title, with nothing pending on it
 * but a revision these tools drafted, unsaved by anyone since. Pure rules; the use cases in
 * `application/ownersWord/` apply them (#1934, #1935).
 */

import { lastDecision } from '@/platform/lib'

import { isNode, markerOf, placedOf } from './pictures'
import { endsWithDecision, type ItemState, sameTitle } from './publishOnRequest'
import { clockText, toEventSchedule } from './suggestion'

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

/**
 * Why a call was refused on an item with a revision already pending (#2208): adding to it would let
 * a change nobody approved go live with this one. It names what that revision changes, never how.
 */
export const revisionPending = (fields: readonly string[] | null): string =>
  'Nothing was changed: an earlier revision of this item is still pending, and publishing would ' +
  `put both live. ${whatItChanges(fields)} Tell the owner, and only on his word send the call ` +
  'again with addToPending: true.'

function whatItChanges(fields: readonly string[] | null): string {
  if (fields === null) return 'What it changes is not known.'
  if (fields.length === 0) return 'So far it changes nothing.'
  return `It differs from the live version in: ${fields.join(', ')}.`
}

/**
 * The answer when another save landed between the read the rules decided on and the write, or the
 * latest version can't be told, so a change nobody looked at is never built on (#2208).
 */
export const SAVED_MEANWHILE =
  'Nothing was changed: the item was saved while this call was running, or its latest version ' +
  'can’t be told. Try once more; if it is refused again, ask staff to look at it in Admin.'

/** Why a new text was refused: it leaves out pictures or blocks the current text holds (`lostFromText`). */
export const textLeavesOut = (lost: readonly string[]): string =>
  `Nothing was changed: the new text leaves out ${lost.join(', ')} from the current text. ` +
  'Keep them in, or ask staff to change it in Admin.'

/** Why a link fix was refused: these replacements, by their place in the list, match no link. */
export const linksNotFound = (unmatched: readonly number[]): string =>
  `Nothing was changed: no link in the current text has the address, and the words when given, in ` +
  `replaceLinks ${placesInList(unmatched)}. Check they are exactly as the text has them.`

/** Why a fix of one link by its words was refused: several links have that address and words. */
export const linksRepeated = (repeated: readonly number[]): string =>
  `Nothing was changed: more than one link has the address and words in replaceLinks ` +
  `${placesInList(repeated)}. Leave words out to change every link with the address.`

const placesInList = (positions: readonly number[]) => positions.map((i) => `#${i + 1}`).join(', ')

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

const TWELVE_HOUR = /^(\d{1,2})(?::([0-5]\d))?\s*([ap])\.?\s*m\.?$/i
const TWENTY_FOUR_HOUR = /^([01]?\d|2[0-3]):([0-5]\d)$/

/**
 * The minutes after midnight of a clock time as an event stores it: "6:00 PM" as the tools write
 * it, or "6 pm", "6:00 p.m." and "18:00" as staff may type it. Null for anything else.
 */
export function clockMinutes(value: unknown): number | null {
  if (typeof value !== 'string') return null
  const time = value.trim()
  const twelve = TWELVE_HOUR.exec(time)
  if (twelve) {
    const hour = Number(twelve[1])
    if (hour < 1 || hour > 12) return null
    const afternoon = twelve[3]?.toLowerCase() === 'p' ? 12 : 0
    return ((hour % 12) + afternoon) * 60 + Number(twelve[2] ?? 0)
  }
  const day = TWENTY_FOUR_HOUR.exec(time)
  return day ? Number(day[1]) * 60 + Number(day[2]) : null
}

/** The answer when an event's start moves alone and its stored times don't give its length. */
export const LENGTH_UNKNOWN =
  'Nothing was changed: the stored times don’t say how long the event runs, so its end can’t ' +
  'move with the new start. Send endsAt with startsAt.'

/**
 * The answer when an event's end would fall after midnight. An event keeps one date with its
 * times on that day, so an end on the next day can't be saved.
 */
export const END_NEXT_DAY =
  'Nothing was changed: the event would end after midnight, and an event here has one date, ' +
  'with its times on that day. Send startsAt with an endsAt before midnight, or with endsAt: ' +
  'null for no end time.'

/**
 * Where an event's end goes when only its start moves (#1848): with the start, so the event keeps
 * its length (the stored end less the stored start) on the site's clock, as a calendar moves an
 * event, so a daylight-saving change never stretches or shrinks it. No end when none is stored. Refused when the stored times
 * can't give the length (one can't be read, or the end isn't after the start), so the caller asks
 * for an end instead of guessing one, and when the end would pass midnight.
 */
export function movedEnd(
  startsAt: string,
  stored: { timeStart: unknown; timeEnd: unknown },
  timeZone: string,
): { timeEnd: string | null } | { refusal: string } {
  if (typeof stored.timeEnd !== 'string' || stored.timeEnd.trim() === '') return { timeEnd: null }
  const start = clockMinutes(stored.timeStart)
  const end = clockMinutes(stored.timeEnd)
  if (start === null || end === null || end <= start) return { refusal: LENGTH_UNKNOWN }
  const newStart = clockMinutes(toEventSchedule({ startsAt }, timeZone).timeStart)
  if (newStart === null) return { refusal: LENGTH_UNKNOWN }
  const newEnd = newStart + end - start
  return newEnd < 24 * 60 ? { timeEnd: clockText(newEnd) } : { refusal: END_NEXT_DAY }
}

type Node = Record<string, unknown>

/** How a library picture is named among what a text holds. */
const LIBRARY_KEEPSAKE = 'the picture '

const words = (name: string) => name.replace(/([A-Z])/g, ' $1').toLowerCase()

/** What a node is that Markdown can't rebuild on its own: a picture or a block, by kind. */
function keepsakeOf(node: Node): string | null {
  const library = markerOf(node) ?? placedOf(node)
  if (library) return `${LIBRARY_KEEPSAKE}${library}`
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

/** The keepsakes counted once however often they appear: a library picture, shown once. */
const libraryOnce = (keepsakes: string[]): string[] =>
  keepsakes.filter((kept, i) => !kept.startsWith(LIBRARY_KEEPSAKE) || keepsakes.indexOf(kept) === i)

/**
 * What a new text leaves out of the old one: each picture or block the old text holds more often
 * than the new one. A library picture counts as kept when the new text marks its place with a
 * `[picture: name]` line, which `setPictures` fills again, and counts once: a picture goes in
 * once now, though an older `setPictures` placed one at every line that asked for it (#1848).
 * Text alone is never counted.
 */
export function lostFromText(before: unknown, after: unknown): string[] {
  const left = new Map<string, number>()
  for (const kept of libraryOnce(keepsakesIn(after))) left.set(kept, (left.get(kept) ?? 0) + 1)
  return libraryOnce(keepsakesIn(before)).filter((kept) => {
    const count = left.get(kept) ?? 0
    if (count > 0) left.set(kept, count - 1)
    return count === 0
  })
}
