import 'server-only'

import type { Where } from 'payload'

import type { ItemId } from '@/platform/lib'
import { PUBLISHED } from '@/platform/payload/published'
import { toStoredId } from '@/platform/payload/storedId'

/**
 * The search rule, as the filter that applies it: a search entry (a post or an event) matches
 * when its title, slug, or search-engine title or description contains `query`. An empty query
 * has no filter, so every entry is listed.
 */
export function searchMatch(query: string): Where | undefined {
  if (!query) return undefined

  return {
    or: [
      { title: { like: query } },
      { 'meta.description': { like: query } },
      { 'meta.title': { like: query } },
      { slug: { like: query } },
    ],
  }
}

/** Matches no post: every stored post has an id. */
const NO_POST: Where = { id: { exists: false } }

/** The stored ids the core's `ids` name; an id that names no stored item is dropped (#1826). */
const storedIds = (ids: readonly ItemId[]): number[] => ids.flatMap((id) => toStoredId(id) ?? [])

/** Posts in one of the categories `categoryIds` names, or none when it names no stored one. */
function inCategories(categoryIds: readonly ItemId[]): Where {
  const stored = storedIds(categoryIds)
  return stored.length > 0 ? { categories: { in: stored } } : NO_POST
}

/**
 * Which posts "latest" lists may show: published ones, leaving out `excludeIds` ("You May Also
 * Like" leaves out the post and its related posts), and only those in one of `categoryIds` when
 * any are given (an archive block limited to some categories). The ids are the core's: an
 * excluded id that names no stored post leaves out nothing.
 */
export function latestPostsWhere({
  excludeIds = [],
  categoryIds = [],
}: {
  excludeIds?: readonly ItemId[]
  categoryIds?: readonly ItemId[]
}): Where {
  const excluded = storedIds(excludeIds)
  return {
    and: [
      PUBLISHED,
      ...(excluded.length > 0 ? [{ id: { not_in: excluded } }] : []),
      ...(categoryIds.length > 0 ? [inCategories(categoryIds)] : []),
    ],
  }
}
