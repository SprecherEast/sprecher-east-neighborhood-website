import { APIError, type PayloadRequest } from 'payload'

import type { Filing, ItemId, StoreAnswer, SuggestedItem, SuggestionIntake } from '@/platform/lib'
import { refusalCause } from '@/platform/payload/suggestionStore'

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

/**
 * What filing did: the item stored, with what was stored, or `duplicate` when the store already
 * holds the same item, which `submitSuggestion` answers with that item's id.
 */
export type Filed = { status: 'created'; id: ItemId; published: boolean } | { status: 'duplicate' }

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

/**
 * The public 400 for an item the store would not take and gave no reason for: it says only that
 * nothing was stored. `submitSuggestion` gives it too, for a race whose other item is gone.
 */
export const notStored = () => new APIError('The suggestion could not be stored.', 400, null, true)

/**
 * The store's own refusal, as the store raised it, so the agent sees what it saw before (#1872),
 * or `notStored` when it gave no cause, never a bare error.
 */
const refusalOf = (answer: StoreAnswer) => refusalCause(answer) ?? notStored()

/**
 * Stores the item through its area's intake as the publish rule decides (#1502, #1872). The filing
 * carries the decision, which the intake turns into the server's ticket; the store answers what it
 * did. A publish attempt that the store refuses or that fails, for any reason but the same item
 * being stored already, falls back to the held draft, with the reason recorded and the answer any
 * draft gets, so a failed publish is not an error to retry in other words. A failed attempt may
 * have stored the item anyway: then that item is set back to the held draft, never stored twice.
 * If setting it back fails too, the agent gets an error, and a retry answers `duplicate`, since the
 * item is stored. A draft the store refuses is the store's own error, unchanged.
 */
export async function createSuggestion<Suggestion extends SuggestedItem>(
  req: PayloadRequest,
  intake: SuggestionIntake<Suggestion>,
  input: SubmitSuggestionInput,
  suggestion: Suggestion,
): Promise<Filed> {
  // A named source run the caller may not name holds the item, with the same answer (#1698)
  const cited = await checkSourceRun(req, input.sourceRunId)
  const sourceRunId = cited === 'record' ? (input.sourceRunId ?? null) : null
  const decision: PublishDecision =
    cited === 'refuse' ? { publish: false, reasons: [HOLD.sourceRun] } : await decide(req, input)
  const filing = (made: PublishDecision): Filing => ({
    publish: made.publish,
    decision: describeDecision(made),
    // The caller's own run, checked by `submitSuggestion` before this (#1698)
    agentRunId: input.runId,
    sourceRunId,
  })

  /** What the store did, in the tool's words: a store that refuses raises its own error. */
  const answerOf = (answer: StoreAnswer): Filed => {
    if (answer.status === 'refused') throw refusalOf(answer)
    if (answer.status === 'duplicate') return answer
    // What was stored, not what was hoped for: the hook has the last word
    return { status: 'created', id: answer.id, published: answer.published }
  }

  /** Falls back to the held draft after a publish attempt that `error` refused or ended. */
  const holdAfter = async (error: unknown, reason: string): Promise<Filed> => {
    const held = { publish: false, reasons: [reason] }
    // The error's name only: its message can carry the item's own text
    const cause = error instanceof Error ? error.name : 'unknown'
    req.payload.logger.warn(`Publish rule: ${input.externalId} kept as a draft after ${cause}`)
    // By this item's own source ID only: an item that merely shares the fingerprint is another one
    const stored = await intake.findStored({ externalId: input.externalId })
    if (stored !== null) {
      await intake.hold(stored, describeDecision(held))
      return { status: 'created', id: stored, published: false }
    }
    const filed = answerOf(await intake.store(suggestion, filing(held)))
    return filed.status === 'created' ? { ...filed, published: false } : filed
  }

  let answer: StoreAnswer
  try {
    answer = await intake.store(suggestion, filing(decision))
  } catch (error) {
    if (!decision.publish) throw error
    return holdAfter(error, HOLD.failed)
  }
  if (answer.status === 'refused' && decision.publish) {
    return holdAfter(refusalCause(answer), HOLD.checks)
  }
  return answerOf(answer)
}
