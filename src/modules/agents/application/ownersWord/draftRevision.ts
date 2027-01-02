import type { EventChanges, PostChanges, RichTextValue } from '@/platform/lib'
import { SITE_TIMEZONE } from '@/platform/lib/timezone'

import { setBillRatesIn } from '../../domain/billRates'
import { type Caller, isOwnersConnection } from '../../domain/caller'
import type {
  BodyReaders,
  OwnersWordRefusal,
  RevisionChanges,
  RevisionDrafted,
  RevisionRequest,
  RevisionStores,
} from '../../domain/ownersWordPorts'
import {
  misplacedLine,
  misplacedLinesIn,
  placedMediaIn,
  placePictures,
} from '../../domain/pictures'
import { replaceLinksIn } from '../../domain/replaceLinks'
import { replaceTextIn } from '../../domain/replaceText'
import {
  canRevise,
  END_NEXT_DAY,
  followsOld,
  linksNotFound,
  linksRepeated,
  lostFromText,
  movedEnd,
  revisionDecision,
  textLeavesOut,
} from '../../domain/revision'
import type { AnyCollectionDesk, PostOrEventDraft } from '../../domain/reviewDesks'
import { toEventSchedule } from '../../domain/suggestion'

/** A step's result: what it gives the save, or why nothing is saved. */
type Step<Value> = { ok: Value } | { refusal: OwnersWordRefusal }

/** A text as the contract carries it: the rules below read and build the editor's nodes. */
const asBody = (content: unknown) => content as RichTextValue

/**
 * The new text, read by the area's own reader, with each library picture the live text shows put
 * back where the new text keeps its `[picture: name]` line, with the media it had (`setPictures`
 * placed it). Refused when it can't be read, has a picture line where no picture can go, or leaves
 * out a picture or block the current text holds.
 */
async function toBody(
  readBody: BodyReaders['posts'],
  markdown: string,
  old: RichTextValue,
  newId: () => string,
): Promise<Step<RichTextValue>> {
  const reading = await readBody(markdown)
  if (!reading.ok) return { refusal: { refused: 'body', problems: reading.problems } }
  const [misplaced] = misplacedLinesIn(reading.body)
  if (misplaced) {
    return {
      refusal: { refused: 'picture-line', problem: misplacedLine(misplaced, 'changed', true) },
    }
  }
  const content = placePictures(reading.body, placedMediaIn(old), newId)
  const lost = lostFromText(old, content)
  if (lost.length > 0) return { refusal: { refused: 'changes', problem: textLeavesOut(lost) } }
  return { ok: asBody(content) }
}

/**
 * The current text with only the named words, links and tax-bill rates changed; refused when one of
 * them can't be told apart in it. The words go first, and never touch a link's; the bill goes last,
 * so its new sources are never taken for links to change.
 */
function toCorrectedBody(
  { replaceText = [], replaceLinks = [], billRates }: RevisionChanges,
  old: RichTextValue,
  newId: () => string,
): Step<RichTextValue> {
  const refuse = (problem: string) => ({ refusal: { refused: 'changes' as const, problem } })
  const worded = replaceTextIn(old, replaceText)
  if ('problem' in worded) return refuse(worded.problem)
  const { content, unmatched, repeated } = replaceLinksIn(worded.content, replaceLinks)
  if (unmatched.length > 0) return refuse(linksNotFound(unmatched))
  if (repeated.length > 0) return refuse(linksRepeated(repeated))
  if (!billRates) return { ok: asBody(content) }
  const billed = setBillRatesIn(content, billRates, newId)
  return 'problem' in billed ? refuse(billed.problem) : { ok: asBody(billed.content) }
}

/**
 * The title and card text, with the search and link-preview texts kept in step when they were
 * empty or the same as the old text (`followsOld`); one staff wrote on purpose stays. A post's card
 * and link preview read one text, so its preview always follows.
 */
function toWords(changes: RevisionChanges, draft: PostOrEventDraft): PostChanges {
  return {
    ...(changes.title !== undefined ? { title: changes.title } : {}),
    ...(changes.title !== undefined && followsOld(draft.previewTitle, draft.title)
      ? { previewTitle: changes.title }
      : {}),
    ...(changes.summary !== undefined ? { summary: changes.summary } : {}),
    ...(changes.summary !== undefined && followsOld(draft.previewSummary, draft.summary)
      ? { previewSummary: changes.summary }
      : {}),
  }
}

/** The text: a whole new one, or the current one corrected, or none when neither is asked. */
async function toText(
  changes: RevisionChanges,
  readBody: BodyReaders['posts'],
  old: RichTextValue,
  newId: () => string,
): Promise<Step<PostChanges>> {
  if (changes.bodyMarkdown !== undefined) {
    const body = await toBody(readBody, changes.bodyMarkdown, old, newId)
    return 'refusal' in body ? body : { ok: { body: body.ok } }
  }
  const { replaceLinks, replaceText, billRates } = changes
  if (replaceLinks !== undefined || replaceText !== undefined || billRates !== undefined) {
    const body = toCorrectedBody(changes, old, newId)
    return 'refusal' in body ? body : { ok: { body: body.ok } }
  }
  return { ok: {} }
}

/**
 * An event's day and times. An end left out moves with the start, so the event keeps its length
 * (`movedEnd`, #1848), unless it is all day; refused when the stored times can't give the length,
 * or when the end, moved or given, would fall after midnight, since an event has one date.
 */
function toSchedule(
  changes: RevisionChanges & { startsAt: string },
  draft: PostOrEventDraft,
): Step<EventChanges> {
  const { date, timeStart, timeEnd } = toEventSchedule(changes, SITE_TIMEZONE)
  if (changes.allDay) return { ok: { day: date, timeStart, timeEnd } }
  if (changes.endsAt === undefined) {
    const stored = { timeStart: draft.timeStart, timeEnd: draft.timeEnd }
    const moved = movedEnd(changes.startsAt, stored, SITE_TIMEZONE)
    if ('refusal' in moved) return { refusal: { refused: 'changes', problem: moved.refusal } }
    return { ok: { day: date, timeStart, timeEnd: moved.timeEnd } }
  }
  // An end on a later day reads as none in the stored times, so it is refused, not dropped
  if (changes.endsAt !== null && timeEnd === null) {
    return { refusal: { refused: 'changes', problem: END_NEXT_DAY } }
  }
  return { ok: { day: date, timeStart, timeEnd } }
}

/**
 * An event's own changes: its day and times when its start moves, where to register, and how people
 * take part.
 */
function toEventChanges(changes: RevisionChanges, draft: PostOrEventDraft): Step<EventChanges> {
  const schedule: Step<EventChanges> =
    changes.startsAt !== undefined
      ? toSchedule({ ...changes, startsAt: changes.startsAt }, draft)
      : { ok: {} }
  if ('refusal' in schedule) return schedule
  return {
    ok: {
      ...schedule.ok,
      ...(changes.registrationUrl !== undefined
        ? { registrationUrl: changes.registrationUrl }
        : {}),
      ...(changes.locationType !== undefined ? { locationType: changes.locationType } : {}),
    },
  }
}

/** A post's own change: the last day it is current news (#2189), or none. */
const toPostChanges = ({ activeUntil }: RevisionChanges): PostChanges =>
  activeUntil !== undefined ? { currentUntil: activeUntil } : {}

/**
 * Drafts a revision of the live item the owner named (#1488, #1935), with every step in this
 * order: the owner's connection, before anything is read (`isOwnersConnection`); the item, live and
 * named by its exact live title, with nothing pending on it but a revision these tools drafted
 * (`canRevise`), and that one only when the call asks to add to it (`addToPending`, #2208); the
 * changes, built only from the fields a revision may change: the words, with
 * the search and link-preview texts that follow them (`followsOld`), then the new text (read by the
 * area that owns the item, its library pictures kept, nothing it held lost) or its links, exact words and tax-bill rates corrected,
 * then on an event its day, times, registration link and how people take part, or on a post its last current day; then
 * the one save, over the version read only (`stale` when another came since), a draft version only, so the live version a visitor reads is not written. An event's changes go to the events desk, a
 * post's to the posts desk, which takes no event field. The item is
 * then read back, so the answer names every field that differs from the live version, whoever drafted
 * it. Each refusal changes nothing and comes back
 * as a value; a store's failure rejects as it came.
 */
export async function draftRevision(
  { desks, bodies }: RevisionStores,
  caller: Caller | null,
  { collection, id, title, changes, addToPending = false }: RevisionRequest,
  now: Date,
  newId: () => string,
): Promise<RevisionDrafted | OwnersWordRefusal> {
  if (!isOwnersConnection(caller)) return { refused: 'not-allowed' }
  const desk: AnyCollectionDesk<'read'> = desks[collection]
  const item = await desk.read(id)
  if (!item || !canRevise(item.state, title)) return { refused: 'not-revisable' }
  if (item.state.latestStatus === 'draft' && !addToPending) {
    return { refused: 'pending', differsFromLive: item.differsFromLive }
  }
  const { latestVersion: version } = item.state
  if (version === null) return { refused: 'stale' }

  const changed = Object.keys(changes)
  const words = toWords(changes, item.draft)
  const text = await toText(changes, bodies[collection], item.draft.body, newId)
  if ('refusal' in text) return text.refusal
  const how = { decision: revisionDecision(caller.id, now, changed), versionOnly: true, version }
  const own: Step<EventChanges> =
    collection === 'events' ? toEventChanges(changes, item.draft) : { ok: {} }
  if ('refusal' in own) return own.refusal
  const answer =
    collection === 'events'
      ? await desks.events.saveDraft(id, { ...words, ...text.ok, ...own.ok }, how)
      : await desks.posts.saveDraft(id, { ...words, ...text.ok, ...toPostChanges(changes) }, how)
  if (answer.status === 'stale') return { refused: 'stale' }
  if (answer.status !== 'saved') return { refused: 'not-saved' }
  // Saved already, so a read that fails now is answered as not known, never as a failed call
  const saved = await desk.read(id).catch(() => null)
  return {
    status: 'revision-drafted',
    collection,
    id,
    title: changes.title ?? item.state.title,
    changed,
    differsFromLive: saved?.differsFromLive ?? null,
    by: caller.id,
  }
}
