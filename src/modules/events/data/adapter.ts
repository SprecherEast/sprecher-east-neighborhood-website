import 'server-only'

import type { EventStore } from '../domain/ports'
import { findCategories, findCategoryIdBySlug, listCategoryIds } from './categories'
import {
  findEventDraftBySlug,
  findEventPage,
  findEventsAfter,
  findUpcomingEvents,
  getEventBySlug,
  listEventSlugs,
} from './queries'
import { findEventsInWindow } from './thisWeek'

/*
 * The Payload adapter, as the entry files bind it (decision 0026 §1.4 and §3.2): the one data/
 * file `server.ts` and `actions.ts` may import (rule L12). It offers the store of events the read
 * port describes, the editor's preview read, and the translator of the stored "this week" block.
 * Nothing else in data/ leaves the module.
 */

/** Events a visitor may see, on Payload. */
export const eventStore: EventStore = {
  findPage: findEventPage,
  findAfter: findEventsAfter,
  findUpcoming: findUpcomingEvents,
  findInWindow: findEventsInWindow,
  getBySlug: getEventBySlug,
  listSlugs: listEventSlugs,
  listCategoryIds,
  findCategories,
  findCategoryIdBySlug,
}

export { findEventDraftBySlug }
export { toThisWeekRequest, type StoredEventsThisWeekBlock } from './mappers'
