import type {
  CategoryStore,
  Filing,
  ItemId,
  StoreAnswer,
  SuggestedEvent,
  SuggestedItem,
  SuggestionIntake,
} from '@/platform/lib'
import { SITE_TIMEZONE } from '@/platform/lib/timezone'

import type { Caller } from '../../domain/caller'
import type {
  FallbackLog,
  IntakesByCollection,
  PublishRuleSettingsStore,
  RunLog,
  SubmitRefusal,
  Submitted,
  SuggestionRequest,
} from '../../domain/ports'
import {
  decidePublish,
  describeDecision,
  HOLD,
  type PublishDecision,
} from '../../domain/publishRule'
import { pickCategoryPicture, toEventSchedule, toSuggestionSlug } from '../../domain/suggestion'
import { checkSourceRun } from '../runs/checkSourceRun'
import { requireOwnRun } from '../runs/requireOwnRun'

/** The stores of one request that filing a suggestion reads and writes, each only as far as it needs. */
export type SubmitStores = {
  runLog: Pick<RunLog, 'findOwnRun' | 'ownerOf'>
  suggestions: IntakesByCollection
  categories: Pick<CategoryStore, 'findBySlugs' | 'findLineage'>
  settings: PublishRuleSettingsStore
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
 * and their picture, and the provenance; for an event, its day, times and place in the site
 * timezone. Checked in this order, as before: the categories, then the body, read by the area's
 * own intake, then an event's start.
 */
async function toSuggestion(
  { categories }: SubmitStores,
  intake: Pick<SuggestionIntake<SuggestedItem>, 'readBody'>,
  request: SuggestionRequest,
): Promise<{ item: SuggestedItem } | { event: SuggestedEvent } | SubmitRefusal> {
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
  if (request.collection === 'posts') return { item }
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
 * What the publish rule decides for this item (#1502), from facts the server holds: the caller's
 * scopes, the site-wide switch and its categories, the source, and the caller's judgment.
 */
async function decide(
  settings: PublishRuleSettingsStore,
  caller: Caller,
  request: SuggestionRequest,
): Promise<PublishDecision> {
  const { switchOn, categories } = await settings.read()
  return decidePublish({
    scopes: caller.scopes,
    switchOn,
    // A stored item answered `duplicate` before this, and this flow only ever creates
    isNew: true,
    collection: request.collection,
    categories: request.categories,
    allowedCategories: categories,
    sourceName: request.sourceName,
    sourceUrl: request.sourceUrl,
    externalId: request.externalId,
    judgment: request.judgment,
  })
}

/**
 * Stores the item through its area's intake as the publish rule decides (#1502, #1872). The filing
 * carries the decision, which the intake turns into the server's ticket; the store answers what it
 * did. A publish attempt that the store refuses or that fails, for any reason but the same item
 * being stored already, falls back to the held draft, with the reason recorded and the answer any
 * draft gets, so a failed publish is not an error to retry in other words. A failed attempt may
 * have stored the item anyway: then that item is set back to the held draft, never stored twice.
 * If setting it back fails too, the failure reaches the caller, and a retry answers `duplicate`,
 * since the item is stored. A draft the store refuses is the store's own refusal, unchanged.
 */
async function file<Suggestion extends SuggestedItem>(
  intake: SuggestionIntake<Suggestion>,
  suggestion: Suggestion,
  decision: PublishDecision,
  { runId, sourceRunId }: { runId: string; sourceRunId: string | null },
  log: FallbackLog,
): Promise<Filed | SubmitRefusal> {
  const filing = (made: PublishDecision): Filing => ({
    publish: made.publish,
    decision: describeDecision(made),
    agentRunId: runId,
    sourceRunId,
  })

  /** What the store did: what was stored, not what was hoped for, since the hook has the last word. */
  const answerOf = (answer: StoreAnswer): Filed | SubmitRefusal =>
    answer.status === 'refused'
      ? { refused: 'store', answer }
      : answer.status === 'duplicate'
        ? answer
        : { status: 'created', id: answer.id, published: answer.published }

  /** Falls back to the held draft after a publish attempt that was refused or failed. */
  const holdAfter = async (
    fallback: Parameters<FallbackLog>[1],
    reason: string,
  ): Promise<Filed | SubmitRefusal> => {
    const held = { publish: false, reasons: [reason] }
    log(suggestion.externalId, fallback)
    // By this item's own source ID only: an item that merely shares the fingerprint is another one
    const stored = await intake.findStored({ externalId: suggestion.externalId })
    if (stored !== null) {
      await intake.hold(stored, describeDecision(held))
      return { status: 'created', id: stored, published: false }
    }
    const filed = answerOf(await intake.store(suggestion, filing(held)))
    return 'status' in filed && filed.status === 'created' ? { ...filed, published: false } : filed
  }

  let answer: StoreAnswer
  try {
    answer = await intake.store(suggestion, filing(decision))
  } catch (error) {
    if (!decision.publish) throw error
    return holdAfter({ thrown: error }, HOLD.failed)
  }
  if (answer.status === 'refused' && decision.publish) {
    return holdAfter({ refused: answer }, HOLD.checks)
  }
  return answerOf(answer)
}

/**
 * Files what an agent suggests (#336, #1502, #1933), with every step in this order: the caller's
 * own run; the same source id or fingerprint stored already, answered `duplicate` with its id; the
 * categories by slug, an unknown one refused; the body, read by the area that owns the item; the
 * run it names as its source, which holds the item when the caller may not name it (#1698); the
 * publish rule's decision; the filing, with the fallback to the held draft; and, when another call
 * stored the same item meanwhile, `duplicate` with that item's id. A caller the server did not
 * check at the MCP address (no credential recorded) has no run to file under. Refusals come back
 * as values for the edge to word; a store's failure outside a publish attempt rejects as it came.
 */
export async function submitSuggestion(
  stores: SubmitStores,
  caller: Caller | null,
  request: SuggestionRequest,
  log: FallbackLog,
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

  // A named source run the caller may not name holds the item, with the same answer (#1698)
  const cited = await checkSourceRun(stores.runLog, caller, request.sourceRunId)
  const decision: PublishDecision =
    cited === 'refuse'
      ? { publish: false, reasons: [HOLD.sourceRun] }
      : await decide(stores.settings, caller, request)
  const runs = {
    runId: request.runId,
    sourceRunId: cited === 'record' ? (request.sourceRunId ?? null) : null,
  }
  const filed =
    'event' in built
      ? await file(stores.suggestions.events, built.event, decision, runs, log)
      : await file(intake, built.item, decision, runs, log)
  if ('refused' in filed || filed.status === 'created') return filed

  // Another call stored the same item between the check and the store
  const raced = await intake.findStored(source)
  // ...and it is gone again: nothing was stored, and there is no id to answer
  return raced === null ? { refused: 'not-stored' } : { status: 'duplicate', id: raced }
}
