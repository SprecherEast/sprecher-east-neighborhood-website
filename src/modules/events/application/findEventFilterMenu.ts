import type { CategoryStore, ItemId } from '@/platform/lib'
import { startOfToday } from '@/platform/lib/timezone'

import { toEventFilterMenu } from '../domain/filterMenu'
import {
  findFilter,
  isCategorySlug,
  type EventCategoryFilter,
  type EventFilterMenu,
} from '../domain/filters'
import type { EventStore } from '../domain/ports'

/**
 * The filter row of /events: the categories with events and every count, as of today in the site
 * timezone. The events give their category ids; the categories are the shared content base's
 * (decision 0026 §1.7). The composition root memoizes it per request, so the layout, the page and
 * its metadata read it once.
 */
export async function findEventFilterMenu(
  events: Pick<EventStore, 'listCategoryIds'>,
  categories: Pick<CategoryStore, 'findByIds'>,
  today: string = startOfToday(),
): Promise<EventFilterMenu> {
  const [upcoming, past] = await Promise.all([
    events.listCategoryIds({ scope: 'upcoming', today }),
    events.listCategoryIds({ scope: 'past', today }),
  ])
  const ids = [...new Set([...upcoming, ...past].flat())]
  return toEventFilterMenu({ upcoming, past }, await categories.findByIds(ids))
}

/**
 * The filter category with `slug`, from a URL or a client request, or `null` when it isn't the
 * slug of a category with events (#122). `menu` gives the filter row.
 */
export async function findEventCategory(
  menu: () => Promise<EventFilterMenu>,
  slug: unknown,
): Promise<EventCategoryFilter | null> {
  // A malformed slug is refused before any read
  if (!isCategorySlug(slug)) return null
  return findFilter((await menu()).categories, slug)
}

/**
 * The id of the category with `slug`, from a client request ("Load more"), or `null` when the slug
 * is malformed or no category has it. One indexed read, so a public action can't make each click
 * rebuild the whole filter row; a category without events simply lists nothing.
 */
export async function findEventCategoryId(
  categories: Pick<CategoryStore, 'findIdBySlug'>,
  slug: unknown,
): Promise<ItemId | null> {
  // A malformed slug is refused before any read
  if (!isCategorySlug(slug)) return null
  return categories.findIdBySlug(slug)
}
