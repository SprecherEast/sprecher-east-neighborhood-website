import { z } from 'zod'

import { type Judgment, readJudgment } from './publishRule'
import { SUGGESTION_CAPS, SUGGESTION_COLLECTIONS } from './suggestion'

/**
 * The review log (#2043): a separate reviewer's judgment of one waiting scout draft, bound to the
 * exact version it read, which the site's publisher (#1976) reads before it publishes anything.
 * Pure rules: what a judgment and a review's input must look like, read strictly, so anything
 * missing, extra or unreadable is refused rather than guessed at. `application/reviews/` applies
 * them; `cms/agentReviews.ts` stores what they accept.
 */

/** The collection that keeps the reviews. */
export const AGENT_REVIEWS = 'agent-reviews' as const

/** The four checks a reviewer makes, each judged once (`intelligence/schemas/review.schema.json`). */
export const REVIEW_STAGES = ['links', 'rules', 'content', 'picture'] as const
export type ReviewStage = (typeof REVIEW_STAGES)[number]

/**
 * Where a review stands: `pending` until the publisher decides (`published` or `held`), or until a
 * newer review of the same item replaces it (`superseded`). `publishing` is the publisher's claim
 * while it publishes (#1976): one runner takes a pending review, then settles it or, when the
 * publish itself failed, gives it back as pending.
 */
export const REVIEW_STATUSES = ['pending', 'publishing', 'published', 'held', 'superseded'] as const
export type ReviewStatus = (typeof REVIEW_STATUSES)[number]

/** A reviewer's judgment: the publish rule's, with exactly the four stages, each once. */
export type ReviewJudgment = Omit<Judgment, 'stages'> & {
  stages: { stage: ReviewStage; verdict: Judgment['verdict']; reason: string }[]
}

/**
 * The judgment, when the publish rule can read it (`readJudgment`: every field, nothing else) and
 * its stages are exactly links, rules, content and picture, each once, in any order; otherwise
 * `null`. A filing agent's own stages (verify, curate) are not a review.
 */
export function readReviewJudgment(value: unknown): ReviewJudgment | null {
  const judgment = readJudgment(value)
  if (!judgment) return null
  const named = judgment.stages.map((stage) => stage.stage)
  const exact =
    named.length === REVIEW_STAGES.length &&
    REVIEW_STAGES.every((stage) => named.filter((name) => name === stage).length === 1)
  return exact ? (judgment as ReviewJudgment) : null
}

/** The most a version token may hold: the review desk's `id@updatedAt`, with room to spare. */
export const VERSION_MAX_LENGTH = 100

/** The most an item id may hold. */
const ITEM_ID_MAX_LENGTH = 40

const text = (max: number) => z.string().trim().min(1).max(max)

/**
 * What a reviewer sends: the item by its collection, id and exact title, the version token it read
 * (`ReviewState.latestVersion`) and its judgment, read on its own (`readReviewJudgment`). Nothing
 * else: who reviewed is the server's to say.
 */
const reviewInput = z
  .object({
    collection: z.enum(SUGGESTION_COLLECTIONS),
    id: text(ITEM_ID_MAX_LENGTH),
    title: text(SUGGESTION_CAPS.title),
    version: text(VERSION_MAX_LENGTH),
    judgment: z.unknown(),
  })
  .strict()

export type ReviewInput = z.infer<typeof reviewInput>

/** The input, when it has exactly these fields in their shapes; otherwise `null`. */
export function readReviewInput(value: unknown): ReviewInput | null {
  const parsed = reviewInput.safeParse(value)
  return parsed.success ? parsed.data : null
}
