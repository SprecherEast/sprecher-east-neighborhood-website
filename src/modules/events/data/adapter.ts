import 'server-only'

import configPromise from '@payload-config'
import { getPayload } from 'payload'

import { payloadCategoryStore } from '@/platform/payload/categoryStore'

import type { EventsAdapter } from '../domain/ports'
import { listCategoryIds } from './categories'
import { toThisWeekRequest, type StoredEventsThisWeekBlock } from './mappers'
import {
  findEventDraftBySlug,
  findEventPage,
  findEventSlug,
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
    findSlug: findEventSlug,
    listSlugs: listEventSlugs,
    listCategoryIds,
  },
  // The editor's preview: the latest draft, behind draft mode in server.ts
  preview: { getBySlug: findEventDraftBySlug },
  // The shared content base's categories, on the same Payload (decision 0026 §1.7)
  categories: payloadCategoryStore(() => getPayload({ config: configPromise })),
  toThisWeekRequest,
}
