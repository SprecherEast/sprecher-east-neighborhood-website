import type { CollectionSlug, DataFromCollectionSlug } from 'payload'

/**
 * What the owner of a content type lets an AI agent read of it over MCP (#1938): the collection,
 * the words an AI tool reads about it, and its agent view, the only fields that ever reach an
 * agent. Each owner declares its own beside its collection, `payload.config.ts` hands them to AI
 * agent access, and `src/payload.config.agentViews.test.ts` pins every field of all of them.
 * A view is checked against the generated type, so a renamed or removed field fails `tsc` instead
 * of silently disappearing from what the agent reads. Nothing personal goes in one.
 */
export type AgentContent<Slug extends CollectionSlug> = {
  slug: Slug
  description: string
  view: readonly (keyof DataFromCollectionSlug<Slug> & string)[]
}

/**
 * The review-queue fields an agent reads of a suggested item (`REVIEW_QUEUE_FIELDS`), the same for
 * an event and a post: never the staff-only publish decision or run ids.
 */
export const REVIEW_QUEUE_VIEW = [
  '_status',
  'moderationStatus',
  'sourceName',
  'sourceUrl',
  'externalId',
  'contentHash',
  'audience',
  'createdAt',
  'updatedAt',
] as const
