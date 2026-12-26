import type {
  CategoryStore,
  Filing,
  ItemId,
  StoreAnswer,
  SuggestedEvent,
  SuggestedItem,
  SuggestedPost,
  SuggestionIntake,
} from '@/platform/lib'
import { SITE_TIMEZONE } from '@/platform/lib/timezone'

import type { Caller } from '../../domain/caller'
import type {
  IntakesByCollection,
  RunLog,
  SubmitRefusal,
  Submitted,
  SuggestionRequest,
} from '../../domain/ports'
import { describeDecision, HOLD } from '../../domain/publishRule'
import { pickCategoryPicture, toEventSchedule, toSuggestionSlug } from '../../domain/suggestion'
import { checkSourceRun } from '../runs/checkSourceRun'
import { requireOwnRun } from '../runs/requireOwnRun'

/**
 * The stores of one request that filing a suggestion reads and writes, each only as far as it
 * needs. Not the publish rule's settings: filing never publishes (#2040).
 */
export type SubmitStores = {
  runLog: Pick<RunLog, 'findOwnRun' | 'ownerOf'>
  suggestions: IntakesByCollection
  categories: Pick<CategoryStore, 'findBySlugs' | 'findLineage'>
}

/** What filing did, before the race check: stored, or the same item stored already. */
type Filed = { status: 'created'; id: ItemId; published: boolean } | { status: 'duplicate' }

const NOT_FOUND = { refused: 'not-found' } as const

/**
 * The chosen categories' ids, in the caller's order, and the picture the suggestion gets (#363):
 * the first category's default image, or its parent's. An unknown slug is refused, never created.
 */
async function resolveCategories(
  categories: SubmitStores['categories'],
  slugs: readonly string[],
): Promise<{ ids: ItemId[]; imageId: ItemId | null } | SubmitRefusal> {
  const bySlug = new Map((await categories.findBySlugs(slugs)).map((entry) => [entry.slug, entry]))
  const unknown = slugs.filter((slug) => !bySlug.has(slug))
  if (unknown.length > 0) return { refused: 'unknown-category', slugs: unknown }
  const ids = slugs.flatMap((slug) => bySlug.get(slug)?.id ?? [])
  return { ids, imageId: pickCategoryPicture(ids, await categories.findLineage(ids)) }
}

/**
 * What is suggested, in the contract's words (#1872): the content, the card text, the categories
 * and their picture, and the provenance; for a post, the last day it is current news, or none
 * (#1817); for an event, its day, times and place in the site timezone. Checked in this order, as
 * before: the categories, then the body, read by the area's own intake, then an event's start.
 */
async function toSuggestion(
  { categories }: SubmitStores,
  intake: Pick<SuggestionIntake<SuggestedItem>, 'readBody'>,
  request: SuggestionRequest,
): Promise<{ post: SuggestedPost } | { event: SuggestedEvent } | SubmitRefusal> {
  const chosen = await resolveCategories(categories, request.categories)
  if ('refused' in chosen) return chosen
  const reading = await intake.readBody(request.bodyMarkdown)
  if (!reading.ok) return { refused: 'body', problems: reading.problems }
  const item: SuggestedItem = {
    title: request.title,
    slug: toSuggestionSlug(request.title, request.contentHash),
    summary: request.summary,
    body: reading.body,
    categoryIds: chosen.ids,
    imageId: chosen.imageId,
    sourceName: request.sourceName,
    sourceUrl: request.sourceUrl,
    externalId: request.externalId,
    contentHash: request.contentHash,
    audience: request.audience,
  }
  if (request.collection === 'posts') {
    return { post: { ...item, currentUntil: request.activeUntil ?? null } }
  }
  const { startsAt } = request
  if (!startsAt) return { refused: 'no-start' }
  const { date, timeStart, timeEnd } = toEventSchedule({ ...request, startsAt }, SITE_TIMEZONE)
  return {
    event: {
      ...item,
      day: date,
      timeStart,
      timeEnd,
      venue: request.venue ?? '',
      address: request.address ?? null,
    },
  }
}

/**
 * Stores the item through its area's intake as a held draft (#1872, #2040): the filing asks for no
 * publish, records the fixed reason, and any other reasons given, for staff, and the store answers
 * what it did. A refusal or a failure reaches the caller as it came, since there is no publish
 * attempt to fall back from.
 */
async function file<Suggestion extends SuggestedItem>(
  intake: SuggestionIntake<Suggestion>,
  suggestion: Suggestion,
  reasons: readonly string[],
  { runId, sourceRunId }: { runId: string; sourceRunId: string | null },
): Promise<Filed | SubmitRefusal> {
  const filing: Filing = {
    publish: false,
    decision: describeDecision({ publish: false, reasons: [HOLD.filed, ...reasons] }),
    agentRunId: runId,
    sourceRunId,
  }
  const answer: StoreAnswer = await intake.store(suggestion, filing)
  // What was stored, not what was hoped for, since the hook has the last word
  if (answer.status === 'refused') return { refused: 'store', answer }
  return answer.status === 'duplicate'
    ? answer
    : { status: 'created', id: answer.id, published: answer.published }
}

/**
 * Files what an agent suggests (#336, #1933) as a held draft, with every step in this order: the
 * caller's own run; the same source id or fingerprint stored already, answered `duplicate` with its
 * id; the categories by slug, an unknown one refused; the body, read by the area that owns the
 * item; the run it names as its source, recorded only when the caller may name it (#1698); the
 * filing; and, when another call stored the same item meanwhile, `duplicate` with that item's id.
 * Filing never publishes (#2040, decision 0029), whatever the caller's scopes, the publish rule's
 * switch or the judgment it sends, which is accepted and never read: only the site's publisher
 * publishes a suggestion, after a separate review. A caller the server did not check at the MCP
 * address (no credential recorded) has no run to file under. Refusals come back as values for the
 * edge to word; a store's failure rejects as it came.
 */
export async function submitSuggestion(
  stores: SubmitStores,
  caller: Caller | null,
  request: SuggestionRequest,
): Promise<Submitted | SubmitRefusal> {
  // Only a request whose credential the MCP address checked files anything (fails closed)
  if (caller === null || caller.credential === null) return NOT_FOUND
  if ((await requireOwnRun(stores.runLog, caller, request.runId)) === 'not-found') return NOT_FOUND

  const intake: SuggestionIntake<SuggestedItem> = stores.suggestions[request.collection]
  const source = { externalId: request.externalId, contentHash: request.contentHash }
  const existing = await intake.findStored(source)
  if (existing !== null) return { status: 'duplicate', id: existing }

  const built = await toSuggestion(stores, intake, request)
  if ('refused' in built) return built

  // A named source run the caller may not name is not recorded, and the draft says why (#1698)
  const cited = await checkSourceRun(stores.runLog, caller, request.sourceRunId)
  const reasons = cited === 'refuse' ? [HOLD.sourceRun] : []
  const runs = {
    runId: request.runId,
    sourceRunId: cited === 'record' ? (request.sourceRunId ?? null) : null,
  }
  const filed =
    'event' in built
      ? await file(stores.suggestions.events, built.event, reasons, runs)
      : await file(stores.suggestions.posts, built.post, reasons, runs)
  if ('refused' in filed || filed.status === 'created') return filed

  // Another call stored the same item between the check and the store
  const raced = await intake.findStored(source)
  // ...and it is gone again: nothing was stored, and there is no id to answer
  return raced === null ? { refused: 'not-stored' } : { status: 'duplicate', id: raced }
}
