import type { ItemId } from '@/platform/lib'

/** A category an event belongs to, from the category tree it shares with posts (#362). */
export type EventCategoryRef = {
  id: ItemId
  title: string
}

/** A category's title, or what it is called when the editor left it empty. */
export function categoryTitle(title: string | null | undefined): string {
  return title || 'Untitled category'
}

/** How an event's categories are named in one line, for example "Parks, Volunteer". */
export function formatEventCategories(categories: readonly EventCategoryRef[]): string {
  return categories.map(({ title }) => title).join(', ')
}
