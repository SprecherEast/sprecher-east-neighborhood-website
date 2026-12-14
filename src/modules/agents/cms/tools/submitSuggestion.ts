import { APIError, NotFound, type PayloadRequest } from 'payload'

import type { BodyProblems } from '@/platform/lib'
import { payloadCategoryStore } from '@/platform/payload/categoryStore'
import { toItemId, toStoredId } from '@/platform/payload/storedId'
import { refusalCause } from '@/platform/payload/suggestionStore'

import type { FallbackLog, SubmitRefusal, Submitted } from '../../domain/ports'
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

/**
 * The warning a publish attempt that fell back to the held draft leaves in the server log: the
 * item's source id and the failure's name only, since its message can carry the item's own text.
 */
export const keptAsDraftLog =
  (req: PayloadRequest): FallbackLog =>
  (externalId, fallback) => {
    const failure = 'thrown' in fallback ? fallback.thrown : refusalCause(fallback.refused)
    const cause = failure instanceof Error ? failure.name : 'unknown'
    req.payload.logger.warn(`Publish rule: ${externalId} kept as a draft after ${cause}`)
  }

/** The answer an agent reads: the store's ids as numbers, in the same order as before. */
const answerOf = (filed: Submitted) =>
  filed.status === 'created'
    ? { status: filed.status, id: answerId(filed.id), published: filed.published }
    : { status: filed.status, id: answerId(filed.id) }

/**
 * Stores the item as the agent (its own access applies), with its source, through the area that
 * owns it: News's intake for a post, Events's for an event (#1872). The publish rule decides
 * whether it is published at once; otherwise, and whenever anything is in doubt, it is an
 * unpublished draft with status `suggested`, held by `holdSuggestions` whatever the agent sends.
 * Either way the answer has the same shape and no reason, so a draft is never an error to retry
 * in other words; the reason is recorded on the item for staff. A publish attempt that fails, for
 * any reason, leaves the held draft instead. The same source ID or fingerprint answers `duplicate`
 * with the stored item's id. The flow is the `submitSuggestion` use case (#1933); this edge reads
 * the input, hands it the caller the server checked, and words its answer. The run's counts are
 * the agent's own to keep in its run log, so this tool doesn't touch them.
 */
export async function submitSuggestion(
  req: PayloadRequest,
  input: SubmitSuggestionInput,
  reach: SuggestionFlowsFor,
) {
  const filed = await reach(req).submitSuggestion(callerOfRequest(req), input, keptAsDraftLog(req))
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
    'the categories find, and the first category’s default image. It is stored as an ' +
    'unpublished draft for staff to review, unless the site’s publish rule lets this client ' +
    'publish it at once (a routine item from an official source, with your complete routine ' +
    'judgment); the server decides, and nothing in the item can change that. Answers ' +
    '{"status":"created","id","published"} or, when the same externalId or contentHash is ' +
    'already stored, {"status":"duplicate","id"}.',
  parameters: submitSuggestionShape,
  handler: async (args: Record<string, unknown>, req: PayloadRequest) =>
    toToolAnswer(await submitSuggestion(req, submitSuggestionInput.parse(args), reach)),
})
