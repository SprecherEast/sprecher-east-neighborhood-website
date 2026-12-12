import 'server-only'

import type { Where } from 'payload'

import type { ItemId } from '@/platform/lib'
import { PUBLISHED } from '@/platform/payload/published'
import { toStoredId } from '@/platform/payload/storedId'

import type { EventScope } from '../domain/scope'
import { inScope } from './scope'

/** Matches no event: every stored event has an id. */
const NO_EVENT: Where = { id: { exists: false } }

/** Events in the category `categoryId` names, or none when it names no stored category (#1826). */
function inCategory(categoryId: ItemId): Where {
  const stored = toStoredId(categoryId)
  return stored === null ? NO_EVENT : { categories: { in: [stored] } }
}

/**
 * What every page of a listing shows: published events in the scope, and with `categoryId` only
 * those in that category (#122). The id comes from a category the server found, never from the
 * request, so no string a visitor sent reaches the query.
 */
export function inListing(scope: EventScope, today: string, categoryId?: ItemId): Where {
  return {
    and: [
      PUBLISHED,
      inScope(scope, today),
      ...(categoryId === undefined ? [] : [inCategory(categoryId)]),
    ],
  }
}
