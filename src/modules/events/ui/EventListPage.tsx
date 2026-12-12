import { notFound } from 'next/navigation'
import React from 'react'

import type { FeedPage } from '@/platform/lib'
import { PageHeader } from '@/platform/ui/PageHeader'

import type { EventCategoryFilter } from '../domain/filters'
import type { EventScope } from '../domain/scope'
import type { EventSummary } from '../domain/types'
import { eventsHref } from './eventsHref'
import { EventsFeed } from './EventsFeed.client'
import { eventListTitle } from './listingLabels'
import { PAGE_SHELL } from '@/platform/ui/layoutSizes'

type EventListPageProps = {
  scope: EventScope
  page: number
  /** The filter the list keeps (#122), or `null` for every event */
  category?: EventCategoryFilter | null
  /** The page's events (`findEventPage`) */
  events: FeedPage<EventSummary>
}

/**
 * A crawlable, no-JavaScript page of the upcoming or past listing: /events and each category's
 * page load more as you scroll, and their "Load more" links here when JavaScript is unavailable.
 * A page past the end is not found.
 */
export function EventListPage({ scope, page, category = null, events }: EventListPageProps) {
  if (page > 1 && page > events.pageCount) notFound()

  return (
    <div className={PAGE_SHELL}>
      <PageHeader
        eyebrow={`Community Calendar · Page ${page}`}
        title={eventListTitle(scope, category?.title)}
        backLink={{
          href: eventsHref(category?.slug),
          label: category ? `Back to all ${category.title} events` : 'Back to all events',
        }}
      />
      <section className="container">
        <EventsFeed scope={scope} initial={events} category={category} headingLevel="h2" />
      </section>
    </div>
  )
}
