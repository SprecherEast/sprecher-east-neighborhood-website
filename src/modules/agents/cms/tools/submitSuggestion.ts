import { APIError, type PayloadRequest, type Where } from 'payload'

import type {
  BodyProblems,
  ItemId,
  SuggestedEvent,
  SuggestedItem,
  SuggestionIntake,
} from '@/platform/lib'
import { SITE_TIMEZONE } from '@/platform/lib/timezone'
import { readMarkdownContent } from '@/platform/payload/markdownContent'
import { toItemId, toStoredId } from '@/platform/payload/storedId'

import {
  type CategoryNode,
  MAX_CATEGORY_DEPTH,
  pickDefaultImage,
  toEventSchedule,
  toSuggestionSlug,
} from '../../domain/suggestion'
import { createSuggestion, notStored } from './createSuggestion'
import { findOwnRun, toToolAnswer } from './runs'
import { submitSuggestionInput, submitSuggestionShape, type SubmitSuggestionInput } from './schemas'
import type { SuggestionIntakes } from './suggestionStores'

type Outcome =
  { status: 'created'; id: number; published: boolean } | { status: 'duplicate'; id: number }

/**
 * The collection's rich-text `content`, in its own editor's nodes, from Markdown: what
 * `submitSuggestion` stores and `draftRevision` (#1488) puts in a revision. The kit reads it
 * (`readMarkdownContent`); a body it can't read is refused here, with the reasons in words the
 * agent can act on.
 */
export function markdownToContent(
  req: PayloadRequest,
  collection: SubmitSuggestionInput['collection'],
  markdown: string,
) {
  const reading = readMarkdownContent(req.payload, collection, markdown)
  if (reading.ok) return reading.value
  throw bodyRefusal(reading.problems)
}

/** A body that can't be read, refused with the reasons in words the agent can act on. */
function bodyRefusal({ refused, unread }: BodyProblems): APIError {
  // A malformed <Chart>, <FactTabs> or <SectionTabs> tag is refused with its reasons, so the agent can fix it
  if (refused.length > 0) {
    return new APIError(refused.map(({ reason }) => reason).join(' '), 400, null, true)
  }
  const which = unread.map(({ tag, count }) => `${count} <${tag}> tag(s)`).join(' and ')
  return new APIError(
    `${which} could not be read, so nothing was stored. Check that every tag ends with /> (a <SectionTabs> ends with </SectionTabs>) and that a quote, brace or bracket inside text is written as \\u0022, \\u007b, \\u007d, \\u005b or \\u005d.`,
    400,
    null,
    true,
  )
}

const idOf = (value: unknown): number | null => {
  if (typeof value === 'number') return value
  if (value && typeof value === 'object' && 'id' in value && typeof value.id === 'number') {
    return value.id
  }
  return null
}

/** The categories found by slug, each with its parent and default image. */
async function findCategoryNodes(
  req: PayloadRequest,
  where: Where,
): Promise<(CategoryNode & { slug: string })[]> {
  const { docs } = await req.payload.find({
    collection: 'categories',
    where,
    depth: 0,
    limit: 100,
    pagination: false,
    select: { slug: true, parent: true, defaultImage: true },
    overrideAccess: false,
    user: req.user,
  })
  return docs.map((doc) => ({
    id: doc.id,
    slug: doc.slug,
    parentId: idOf(doc.parent),
    defaultImageId: idOf(doc.defaultImage),
  }))
}

/** Loads the parents of the categories found, a level at a time, until every chain ends. */
async function withParents(req: PayloadRequest, byId: Map<number, CategoryNode>) {
  // The rule stops at its depth, so this does too
  for (let level = 0; level < MAX_CATEGORY_DEPTH; level++) {
    const missing = [...byId.values()]
      .map((node) => node.parentId)
      .filter((id): id is number => id !== null && !byId.has(id))
    if (missing.length === 0) break
    for (const node of await findCategoryNodes(req, { id: { in: missing } }))
      byId.set(node.id, node)
  }
  return byId
}

/**
 * The chosen categories' ids, in the agent's order, and the image the suggestion gets (#363): the
 * first category's default image, or its parent's. An unknown slug is refused, never created.
 */
async function resolveCategories(req: PayloadRequest, slugs: readonly string[]) {
  const found = await findCategoryNodes(req, { slug: { in: [...slugs] } })
  const bySlug = new Map(found.map((node) => [node.slug, node]))
  const unknown = slugs.filter((slug) => !bySlug.has(slug))
  if (unknown.length > 0) {
    throw new APIError(`Unknown category: ${unknown.join(', ')}.`, 400, null, true)
  }
  const byId = await withParents(req, new Map(found.map((node) => [node.id, node])))
  const ids = slugs.flatMap((slug) => bySlug.get(slug)?.id ?? [])
  return { ids, imageId: pickDefaultImage(ids, byId) }
}

/**
 * The image a suggestion filed under these categories gets, by their ids: what `setPictures`
 * (#1671) puts back as the cover when it takes its pictures out.
 */
export async function categoryImage(req: PayloadRequest, ids: readonly number[]) {
  if (ids.length === 0) return null
  const found = await findCategoryNodes(req, { id: { in: [...ids] } })
  const byId = await withParents(req, new Map(found.map((node) => [node.id, node])))
  return pickDefaultImage(ids, byId)
}

/**
 * What is suggested, in the contract's words (#1872): the content, the card text, the categories
 * and their image, and the provenance. The area's own binding maps it onto its fields. Checked in
 * this order, as before: the categories, then the body, read by the area's own intake.
 */
async function toSuggestedItem(
  req: PayloadRequest,
  input: SubmitSuggestionInput,
  intake: Pick<SuggestionIntake<SuggestedItem>, 'readBody'>,
): Promise<SuggestedItem> {
  const { ids, imageId } = await resolveCategories(req, input.categories)
  const reading = await intake.readBody(input.bodyMarkdown)
  if (!reading.ok) throw bodyRefusal(reading.problems)
  return {
    title: input.title,
    slug: toSuggestionSlug(input.title, input.contentHash),
    summary: input.summary,
    body: reading.body,
    categoryIds: ids.map(toItemId),
    imageId: imageId === null ? null : toItemId(imageId),
    sourceName: input.sourceName,
    sourceUrl: input.sourceUrl,
    externalId: input.externalId,
    contentHash: input.contentHash,
    audience: input.audience,
  }
}

/** An event: what every suggestion has, and its day, times and place in the site timezone. */
function toSuggestedEvent(input: SubmitSuggestionInput, item: SuggestedItem): SuggestedEvent {
  if (!input.startsAt) throw new APIError('An event needs startsAt.', 400, null, true)
  const { date, timeStart, timeEnd } = toEventSchedule(
    { ...input, startsAt: input.startsAt },
    SITE_TIMEZONE,
  )
  return {
    ...item,
    day: date,
    timeStart,
    timeEnd,
    venue: input.venue ?? '',
    address: input.address ?? null,
  }
}

/** The stored item's id as the tool's answer gives it: a number. */
function answerId(id: ItemId): number {
  const stored = toStoredId(id)
  if (stored === null) throw new Error('The store answered an id it never gives.')
  return stored
}

/**
 * Files the item through its area's intake: `duplicate` with the stored id when the same source
 * id or fingerprint is stored, else the suggestion, filed by `createSuggestion`.
 */
async function fileThrough<Suggestion extends SuggestedItem>(
  req: PayloadRequest,
  input: SubmitSuggestionInput,
  intake: SuggestionIntake<Suggestion>,
  complete: (item: SuggestedItem) => Suggestion,
): Promise<Outcome> {
  const source = { externalId: input.externalId, contentHash: input.contentHash }
  const existing = await intake.findStored(source)
  if (existing !== null) return { status: 'duplicate', id: answerId(existing) }
  const suggestion = complete(await toSuggestedItem(req, input, intake))
  const filed = await createSuggestion(req, intake, input, suggestion)
  if (filed.status === 'created') {
    return { status: 'created', id: answerId(filed.id), published: filed.published }
  }
  // Another call stored the same item between the check and the create
  const raced = await intake.findStored(source)
  // ...and it is gone again: nothing was stored, and there is no id to answer
  if (raced === null) throw notStored()
  return { status: 'duplicate', id: answerId(raced) }
}

/**
 * Stores the item as the agent (its own access applies), with its source, through the area that
 * owns it: News's intake for a post, Events's for an event (#1872). The publish rule decides
 * whether it is published at once; otherwise, and whenever anything is in doubt, it is an
 * unpublished draft with status `suggested`, held by `holdSuggestions` whatever the agent sends.
 * Either way the answer has the same shape and no reason, so a draft is never an error to retry
 * in other words; the reason is recorded on the item for staff. A publish attempt that fails, for
 * any reason, leaves the held draft instead (`createSuggestion.ts`). The same source ID or
 * fingerprint answers `duplicate` with the stored item's id. The run's counts are the agent's own
 * to keep in its run log, so this tool doesn't touch them.
 */
export async function submitSuggestion(
  req: PayloadRequest,
  input: SubmitSuggestionInput,
  intakes: SuggestionIntakes,
): Promise<Outcome> {
  await findOwnRun(req, input.runId)
  return input.collection === 'posts'
    ? fileThrough(req, input, intakes.posts(req), (item) => item)
    : fileThrough(req, input, intakes.events(req), (item) => toSuggestedEvent(input, item))
}

/**
 * The tool, filing through the intakes of the areas' suggestion contracts that `createMcpOptions`
 * is given: only their intakes, never their review desks (`intakesOf`).
 */
export const submitSuggestionTool = (intakes: SuggestionIntakes) => ({
  name: 'submitSuggestion',
  description:
    'Suggest a new event or news post, with its card summary and one or two category slugs from ' +
    'the categories find, and the first category’s default image. It is stored as an ' +
    'unpublished draft for staff to review, unless the site’s publish rule lets this client ' +
    'publish it at once (a routine item from an official source, with your complete routine ' +
    'judgment); the server decides, and nothing in the item can change that. Answers ' +
    '{"status":"created","id","published"} or, when the same externalId or contentHash is ' +
    'already stored, {"status":"duplicate","id"}.',
  parameters: submitSuggestionShape,
  handler: async (args: Record<string, unknown>, req: PayloadRequest) =>
    toToolAnswer(await submitSuggestion(req, submitSuggestionInput.parse(args), intakes)),
})
