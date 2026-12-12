import { convertMarkdownToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import { APIError, type PayloadRequest, type RichTextField, type Where } from 'payload'

import { SITE_TIMEZONE } from '@/platform/lib/timezone'
import { collectTagRefusals, unreadTags } from '@/platform/richtext/editorial/editorialTag'

import {
  type CategoryNode,
  MAX_CATEGORY_DEPTH,
  pickDefaultImage,
  toEventSchedule,
  toSuggestionSlug,
} from '../../domain/suggestion'
import { createSuggestion, findStoredId, isUniqueRefusal } from './createSuggestion'
import { findOwnRun, toToolAnswer } from './runs'
import { submitSuggestionInput, submitSuggestionShape, type SubmitSuggestionInput } from './schemas'

type Outcome =
  { status: 'created'; id: number; published: boolean } | { status: 'duplicate'; id: number }

/**
 * The collection's rich-text `content`, in its own editor's nodes, from Markdown: what
 * `submitSuggestion` stores and `draftRevision` (#1488) puts in a revision.
 */
export function markdownToContent(
  req: PayloadRequest,
  collection: SubmitSuggestionInput['collection'],
  markdown: string,
) {
  const field = req.payload.collections[collection].config.flattenedFields.find(
    (f): f is RichTextField => f.name === 'content' && f.type === 'richText',
  )
  if (!field) throw new APIError(`${collection} has no content field`, 500)
  const editorConfig = editorConfigFactory.fromField({ field })
  // A malformed <Chart>, <FactTabs> or <SectionTabs> tag is refused with its reasons, so the agent can fix it
  const { value, refusals } = collectTagRefusals(() =>
    convertMarkdownToLexical({ editorConfig, markdown }),
  )
  if (refusals.length > 0) throw new APIError(refusals.join(' '), 400, null, true)
  // A tag Payload can't find the end of is dropped with the whole body, and nothing says so
  const unread = unreadTags(markdown, value, refusals)
  if (unread.length > 0) {
    const which = unread.map(({ name, count }) => `${count} <${name}> tag(s)`).join(' and ')
    throw new APIError(
      `${which} could not be read, so nothing was stored. Check that every tag ends with /> (a <SectionTabs> ends with </SectionTabs>) and that a quote, brace or bracket inside text is written as \\u0022, \\u007b, \\u007d, \\u005b or \\u005d.`,
      400,
      null,
      true,
    )
  }
  return value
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
 * The fields to store: the content, the card text, the categories and their image, the
 * provenance, and for an event its day, times and place.
 */
async function toData(
  req: PayloadRequest,
  input: SubmitSuggestionInput,
): Promise<Record<string, unknown>> {
  const { ids, imageId } = await resolveCategories(req, input.categories)
  const shared = {
    title: input.title,
    slug: toSuggestionSlug(input.title, input.contentHash),
    content: markdownToContent(req, input.collection, input.bodyMarkdown),
    categories: ids,
    heroImage: imageId,
    _status: 'draft',
    moderationStatus: 'suggested',
    sourceName: input.sourceName,
    sourceUrl: input.sourceUrl,
    externalId: input.externalId,
    contentHash: input.contentHash,
    audience: input.audience,
  }
  // Cards show a post's search-engine description and share image, and an event's description
  if (input.collection === 'posts') {
    return { ...shared, meta: { description: input.summary, image: imageId } }
  }
  if (!input.startsAt) throw new APIError('An event needs startsAt.', 400, null, true)
  return {
    ...shared,
    description: input.summary,
    ...toEventSchedule({ ...input, startsAt: input.startsAt }, SITE_TIMEZONE),
    locationName: input.venue || null,
    locationAddress: input.address || null,
  }
}

/** The item already stored with this source ID or fingerprint, if any. */
const findDuplicate = (req: PayloadRequest, input: SubmitSuggestionInput) =>
  findStoredId(req, input, {
    or: [
      { externalId: { equals: input.externalId } },
      { contentHash: { equals: input.contentHash } },
    ],
  })

/**
 * Stores the item as the agent (its own access applies), with its source. The publish rule
 * decides whether it is published at once; otherwise, and whenever anything is in doubt, it is an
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
): Promise<Outcome> {
  await findOwnRun(req, input.runId)
  const existing = await findDuplicate(req, input)
  if (existing !== null) return { status: 'duplicate', id: existing }
  const data = await toData(req, input)
  try {
    const created = await createSuggestion(req, input, data)
    return { status: 'created', ...created }
  } catch (error) {
    // Another call stored the same item between the check and the create
    const raced = isUniqueRefusal(error) ? await findDuplicate(req, input) : null
    if (raced === null) throw error
    return { status: 'duplicate', id: raced }
  }
}

export const submitSuggestionTool = {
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
    toToolAnswer(await submitSuggestion(req, submitSuggestionInput.parse(args))),
}
