import 'server-only'

import type { EventsAdapter } from '../domain/ports'
import { findCategories, findCategoryIdBySlug, listCategoryIds } from './categories'
import { toThisWeekRequest, type StoredEventsThisWeekBlock } from './mappers'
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
 * The Payload adapter, as the composition root binds it (decision 0026 §1.4 and §3.2, rule L12):
 * the one data/ file `server.ts` and `actions.ts` may import, exporting one value of the port's
 * `EventsAdapter` type and nothing else (lint and the scan hold it to that). No query leaves data/
 * except as a store's method.
 */
export const eventsAdapter: EventsAdapter<StoredEventsThisWeekBlock> = {
  // Events a visitor may see
  events: {
    findPage: findEventPage,
    findAfter: findEventsAfter,
    findUpcoming: findUpcomingEvents,
    findInWindow: findEventsInWindow,
    getBySlug: getEventBySlug,
    listSlugs: listEventSlugs,
    listCategoryIds,
    findCategories,
    findCategoryIdBySlug,
  },
  // The editor's preview: the latest draft, behind draft mode in server.ts
  preview: { getBySlug: findEventDraftBySlug },
  toThisWeekRequest,
}
