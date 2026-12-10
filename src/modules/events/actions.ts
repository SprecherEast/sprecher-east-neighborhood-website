'use server'

import { startOfToday } from '@/platform/lib/timezone'

import { eventsAdapter } from './data/adapter'
import { toEventBookmark } from './domain/bookmark'
import { isEventScope } from './domain/scope'
import { findEventCategoryId } from './application/findEventFilterMenu'
import { findEventsAfter } from './application/findEventsAfter'

/**
 * The next upcoming or past events for the /events listing ("Load more"): those after `cursor`,
 * the bookmark the previous page returned (#125), as of today in the site timezone, read here at
 * the edge (#1827). `category` is the slug of the filter on screen, or `null` for every event
 * (#122); it must be the slug of a category, and only that category's id reaches the store.
 */
export async function loadMoreEvents(scope: unknown, cursor: unknown, category: unknown = null) {
  const { events, categories } = eventsAdapter
  const after = toEventBookmark(cursor)
  if (!isEventScope(scope) || after === null) throw new Error('Invalid request')
  const today = startOfToday()
  if (category === null) return findEventsAfter(events, today, scope, after)

  const categoryId = await findEventCategoryId(categories, category)
  if (categoryId === null) throw new Error('Invalid request')
  return findEventsAfter(events, today, scope, after, categoryId)
}
