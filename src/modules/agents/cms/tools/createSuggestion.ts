import { type PayloadRequest, type RequiredDataFromCollectionSlug, ValidationError } from 'payload'

import { issuePublishTicket, spendPublishTicket } from '@/platform/payload/publishTicket'

import {
  decidePublish,
  describeDecision,
  HOLD,
  type PublishDecision,
} from '../../domain/publishRule'
import { readPublishRuleSettings } from '../publishRuleSettings'
import { scopesOfRequest } from '../scopes'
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
) {
  const context = issuePublishTicket({
    collection: input.collection,
    externalId: input.externalId,
    publish: decision.publish,
    decision: describeDecision(decision),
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
 * Stores the item as the publish rule decides (#1502). A publish attempt that fails for any reason
 * but the same item being stored already falls back to the held draft, with the reason recorded
 * and the answer any draft gets, so a failed publish is not an error to retry in other words. A
 * failed attempt may have stored the item anyway (`findStored` looks): that item is held, never
 * stored twice.
 */
export async function createSuggestion(
  req: PayloadRequest,
  input: SubmitSuggestionInput,
  data: Record<string, unknown>,
  findStored: () => Promise<number | null>,
): Promise<Created> {
  const decision = await decide(req, input)
  try {
    const doc = await createWith(req, input, data, decision)
    // What was stored, not what was hoped for: the hook has the last word
    return { id: doc.id, published: doc._status === 'published' }
  } catch (error) {
    if (!decision.publish || isUniqueRefusal(error)) throw error
    const refused = error instanceof ValidationError
    const held = { publish: false, reasons: [refused ? HOLD.checks : HOLD.failed] }
    // The error's name only: its message can carry the item's own text
    const cause = error instanceof Error ? error.name : 'unknown'
    req.payload.logger.warn(`Publish rule: ${input.externalId} kept as a draft after ${cause}`)
    const stored = await findStored()
    if (stored !== null) return holdStored(req, input, stored, held)
    const doc = await createWith(req, input, data, held)
    return { id: doc.id, published: false }
  }
}
