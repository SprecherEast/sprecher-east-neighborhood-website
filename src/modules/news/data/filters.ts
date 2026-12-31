import 'server-only'

import type { Where } from 'payload'

import type { ItemId } from '@/platform/lib'
import { PUBLISHED } from '@/platform/payload/published'
import { MATCHES_NO_ROW, toStoredIds } from '@/platform/payload/storedId'

import type { PostListing } from '../domain/ports'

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

/** Posts in one of the categories `categoryIds` names, or none when it names no stored one. */
function inCategories(categoryIds: readonly ItemId[]): Where {
  const stored = toStoredIds(categoryIds)
  return stored.length > 0 ? { categories: { in: stored } } : MATCHES_NO_ROW
}

/**
 * The posts on a shelf on `today` (#1817, `domain/current.ts`): the News list's are those with no
 * "current until" day or one on `today` or later; Past news's, those whose day is before `today`.
 * A stored day is the admin's day-only picker's, noon UTC on that day, and `today` is midnight UTC
 * on the site-timezone date, so comparing the two compares the days.
 */
export function shelfWhere({ shelf, today }: PostListing): Where {
  if (shelf === 'past') return { activeUntil: { less_than: today } }
  return {
    or: [{ activeUntil: { exists: false } }, { activeUntil: { greater_than_equal: today } }],
  }
}

/** The published posts a listing holds. */
export function listingWhere(listing: PostListing): Where {
  return { and: [PUBLISHED, shelfWhere(listing)] }
}

/**
 * Which posts "latest" lists may show: published ones current on `today`, leaving out `excludeIds` ("You May Also
 * Like" leaves out the post and its related posts), and only those in one of `categoryIds` when
 * any are given (an archive block limited to some categories). The ids are the core's: an
 * excluded id that names no stored post leaves out nothing.
 */
export function latestPostsWhere({
  today,
  excludeIds = [],
  categoryIds = [],
}: {
  today: string
  excludeIds?: readonly ItemId[]
  categoryIds?: readonly ItemId[]
}): Where {
  const excluded = toStoredIds(excludeIds)
  return {
    and: [
      PUBLISHED,
      shelfWhere({ shelf: 'current', today }),
      ...(excluded.length > 0 ? [{ id: { not_in: excluded } }] : []),
      ...(categoryIds.length > 0 ? [inCategories(categoryIds)] : []),
    ],
  }
}
