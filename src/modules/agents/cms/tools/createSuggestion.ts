import {
  type PayloadRequest,
  type RequiredDataFromCollectionSlug,
  ValidationError,
  type Where,
} from 'payload'

import { issuePublishTicket, spendPublishTicket } from '@/platform/payload/publishTicket'

import {
  decidePublish,
  describeDecision,
  HOLD,
  type PublishDecision,
} from '../../domain/publishRule'
import { readPublishRuleSettings } from '../publishRuleSettings'
import { scopesOfRequest } from '../scopes'
import { checkSourceRun } from '../sourceRun'
import type { SubmitSuggestionInput } from './schemas'

type Created = { id: number; published: boolean }

/** The database refusing a second item with the same source ID or fingerprint. */
export const isUniqueRefusal = (error: unknown) =>
  error instanceof ValidationError &&
  error.data.errors.some((e) => e.path === 'externalId' || e.path === 'contentHash')

/**
 * What the publish rule decides for this item (#1502), from facts the server holds: the request's
 * scopes, the site-wide switch and its categories, the source, and the caller's judgment.
 */
async function decide(req: PayloadRequest, input: SubmitSuggestionInput): Promise<PublishDecision> {
  const settings = await readPublishRuleSettings(req)
  return decidePublish({
    scopes: scopesOfRequest(req),
    switchOn: settings.switchOn,
    // A stored item answered `duplicate` before this, and this tool only ever creates
    isNew: true,
    collection: input.collection,
    categories: input.categories,
    allowedCategories: settings.categories,
    sourceName: input.sourceName,
    sourceUrl: input.sourceUrl,
    externalId: input.externalId,
    judgment: input.judgment,
  })
}

/** Creates the item with a ticket carrying the decision; the ticket is spent when it is done. */
async function createWith(
  req: PayloadRequest,
  input: SubmitSuggestionInput,
  data: Record<string, unknown>,
  decision: PublishDecision,
  sourceRunId: string | null,
) {
  const context = issuePublishTicket({
    collection: input.collection,
    externalId: input.externalId,
    publish: decision.publish,
    decision: describeDecision(decision),
    // The caller's own run, checked by `submitSuggestion` before this (#1698)
    agentRunId: input.runId,
    sourceRunId,
  })
  const common = {
    collection: input.collection,
    depth: 0,
    overrideAccess: false,
    user: req.user,
    context,
  } as const
  try {
    return decision.publish
      ? await req.payload.create({
          ...common,
          // Built and checked by `toData`; a publish runs the collection's full validation too
          data: { ...data, _status: 'published' } as RequiredDataFromCollectionSlug<'events'>,
        })
      : await req.payload.create({ ...common, data, draft: true })
  } finally {
    spendPublishTicket(context)
  }
}

/**
 * Holds an item a failed publish attempt stored anyway (a hook failed after the write, with no
 * transaction to undo it): an unpublished `suggested` draft, with the reason. The server writes it,
 * since an agent can't update and no API write reaches the decision.
 */
async function holdStored(
  req: PayloadRequest,
  input: SubmitSuggestionInput,
  id: number,
  held: PublishDecision,
): Promise<Created> {
  await req.payload.update({
    collection: input.collection,
    id,
    data: {
      _status: 'draft',
      moderationStatus: 'suggested',
      publishDecision: describeDecision(held),
    },
    depth: 0,
    overrideAccess: true,
  })
  return { id, published: false }
}

/**
 * The id of the item stored in this item's collection that `where` matches, if any. Read with
 * access bypassed: suggestions are drafts the agent can't read, and only the id is used.
 */
export async function findStoredId(
  req: PayloadRequest,
  input: SubmitSuggestionInput,
  where: Where,
) {
  const { docs } = await req.payload.find({
    collection: input.collection,
    where,
    limit: 1,
    depth: 0,
    select: {},
    overrideAccess: true,
  })
  return docs[0]?.id ?? null
}

/**
 * The item a failed publish attempt may have stored, by this item's own source ID only: an item
 * that merely shares the fingerprint is another one, never set back.
 */
const findStored = (req: PayloadRequest, input: SubmitSuggestionInput) =>
  findStoredId(req, input, { externalId: { equals: input.externalId } })

/**
 * Stores the item as the publish rule decides (#1502). A publish attempt that fails for any reason
 * but the same item being stored already falls back to the held draft, with the reason recorded
 * and the answer any draft gets, so a failed publish is not an error to retry in other words. A
 * failed attempt may have stored the item anyway: then that item is set back to the held draft,
 * never stored twice. If setting it back fails too, the agent gets an error, and a retry answers
 * `duplicate`, since the item is stored.
 */
export async function createSuggestion(
  req: PayloadRequest,
  input: SubmitSuggestionInput,
  data: Record<string, unknown>,
): Promise<Created> {
  // A named source run the caller may not name holds the item, with the same answer (#1698)
  const cited = await checkSourceRun(req, input.sourceRunId)
  const sourceRunId = cited === 'record' ? (input.sourceRunId ?? null) : null
  const decision: PublishDecision =
    cited === 'refuse' ? { publish: false, reasons: [HOLD.sourceRun] } : await decide(req, input)
  try {
    const doc = await createWith(req, input, data, decision, sourceRunId)
    // What was stored, not what was hoped for: the hook has the last word
    return { id: doc.id, published: doc._status === 'published' }
  } catch (error) {
    if (!decision.publish || isUniqueRefusal(error)) throw error
    const refused = error instanceof ValidationError
    const held = { publish: false, reasons: [refused ? HOLD.checks : HOLD.failed] }
    // The error's name only: its message can carry the item's own text
    const cause = error instanceof Error ? error.name : 'unknown'
    req.payload.logger.warn(`Publish rule: ${input.externalId} kept as a draft after ${cause}`)
    const stored = await findStored(req, input)
    if (stored !== null) return holdStored(req, input, stored, held)
    const doc = await createWith(req, input, data, held, sourceRunId)
    return { id: doc.id, published: false }
  }
}
