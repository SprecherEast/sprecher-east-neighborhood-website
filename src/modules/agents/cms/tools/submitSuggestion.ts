import { APIError, NotFound, type PayloadRequest } from 'payload'

import type { BodyProblems } from '@/platform/lib'
import { payloadCategoryStore } from '@/platform/payload/categoryStore'
import { toItemId, toStoredId } from '@/platform/payload/storedId'
import { refusalCause } from '@/platform/payload/suggestionStore'

import type { SubmitRefusal, Submitted } from '../../domain/ports'
import { pickCategoryPicture } from '../../domain/suggestion'
import type { SuggestionFlowsFor } from '../flows'
import { callerOfRequest } from '../scopes'
import { answerId, toToolAnswer } from './runs'
import { submitSuggestionInput, submitSuggestionShape, type SubmitSuggestionInput } from './schemas'

/**
 * A body the area's reader can't read, refused with the reasons in words the agent can act on:
 * what `submitSuggestion` stores and `draftRevision` (#1488) puts in a revision.
 */
export function bodyRefusal({ refused, unread }: BodyProblems): APIError {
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

/**
 * The image a suggestion filed under these categories gets, by their ids: what `setPictures`
 * (#1671) puts back as the cover when it takes its pictures out. The same rule the use case applies
 * (`pickCategoryPicture`), on the content base's categories store; it moves with `setPictures`.
 */
export async function categoryImage(req: PayloadRequest, ids: readonly number[]) {
  if (ids.length === 0) return null
  const chosen = ids.map(toItemId)
  const lineage = await payloadCategoryStore(async () => req.payload).findLineage(chosen)
  const picture = pickCategoryPicture(chosen, lineage)
  return picture === null ? null : toStoredId(picture)
}

/**
 * The public 400 for an item the store would not take and gave no reason for: it says only that
 * nothing was stored. Also the answer to a race whose other item is gone.
 */
const notStored = () => new APIError('The suggestion could not be stored.', 400, null, true)

/** Each refusal as the agent saw it before the flow moved (#1933): the same status and words. */
function refusalOf(req: PayloadRequest, refusal: SubmitRefusal): unknown {
  switch (refusal.refused) {
    case 'not-found':
      return new NotFound(req.t)
    case 'unknown-category':
      return new APIError(`Unknown category: ${refusal.slugs.join(', ')}.`, 400, null, true)
    case 'body':
      return bodyRefusal(refusal.problems)
    case 'no-start':
      return new APIError('An event needs startsAt.', 400, null, true)
    // The store's own refusal, as the store raised it (#1872), never a bare error
    case 'store':
      return refusalCause(refusal.answer) ?? notStored()
    case 'not-stored':
      return notStored()
  }
}

/** The answer an agent reads: the store's ids as numbers, in the same order as before. */
const answerOf = (filed: Submitted) =>
  filed.status === 'created'
    ? { status: filed.status, id: answerId(filed.id), published: filed.published }
    : { status: filed.status, id: answerId(filed.id) }

/**
 * Stores the item as the agent (its own access applies), with its source, through the area that
 * owns it: News's intake for a post, Events's for an event (#1872). It is always an unpublished
 * draft with status `suggested`, held by `holdSuggestions` whatever the agent sends: filing never
 * publishes, whatever the client's scopes, the publish rule's switch or the judgment it sends,
 * which is accepted and never read (#2040, decision 0029). Only the site's publisher publishes a
 * suggestion, after a separate review. The answer keeps its shape, `published` always false, and
 * the reason is recorded on the item for staff. The same source ID or fingerprint answers
 * `duplicate` with the stored item's id. The flow is the `submitSuggestion` use case (#1933); this
 * edge reads the input, hands it the caller the server checked, and words its answer. The run's
 * counts are the agent's own to keep in its run log, so this tool doesn't touch them.
 */
export async function submitSuggestion(
  req: PayloadRequest,
  input: SubmitSuggestionInput,
  reach: SuggestionFlowsFor,
) {
  const filed = await reach(req).submitSuggestion(callerOfRequest(req), input)
  if ('refused' in filed) throw refusalOf(req, filed)
  return answerOf(filed)
}

/**
 * The tool, given only the flow that files a suggestion, which `cms.ts` binds to the intakes of
 * the areas' suggestion contracts, never their review desks (`intakesOf`).
 */
export const submitSuggestionTool = (reach: SuggestionFlowsFor) => ({
  name: 'submitSuggestion',
  description:
    'Suggest a new event or news post, with its card summary and one or two category slugs from ' +
    'the categories find, and the first category’s default image. It is always stored as an ' +
    'unpublished draft for review: filing never publishes, whatever this client’s scopes or ' +
    'the item say, and the site publishes a suggestion only after a separate review. Answers ' +
    '{"status":"created","id","published"}, with published false, or, when the same ' +
    'externalId or contentHash is already stored, {"status":"duplicate","id"}.',
  parameters: submitSuggestionShape,
  handler: async (args: Record<string, unknown>, req: PayloadRequest) =>
    toToolAnswer(await submitSuggestion(req, submitSuggestionInput.parse(args), reach)),
})
