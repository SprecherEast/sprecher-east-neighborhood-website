import type { RequiredDataFromCollectionSlug } from 'payload'

import { block, p, root } from '../../src/endpoints/seed/helpers/lexical'

// The post and the event the timeline test reads (#2291). Their dates are counted from the day the
// database is filled, and written with no year, as an editor types them, so they are read from the
// day the item was published or added.

export const TIMELINE_POST_SLUG = 'timeline-check'
export const TIMELINE_EVENT_SLUG = 'timeline-event-check'

const DAY_MS = 24 * 60 * 60 * 1000
const fromNow = (days: number) => new Date(Date.now() + days * DAY_MS)

const label = (days: number) => dayLabel(fromNow(days))

/** The day in Madison as the site's editors write one: "Mon., Jan. 18" */
export function dayLabel(at: Date): string {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', ...options }).format(at)
  return `${part({ weekday: 'short' })}., ${part({ month: 'short' })}. ${part({ day: 'numeric' })}`
}

type Milestone = [date: string, status: string, title: string]
const timeline = (...entries: Milestone[]) => ({
  blockType: 'timeline',
  entries: entries.map(([date, status, title], index) => ({
    id: `m${index}`,
    date,
    status,
    title,
  })),
})

const tab = (name: string, count: string, panel: object) => ({
  value: count,
  label: name,
  icon: 'date',
  certainty: 'confirmed',
  heading: `Closed in ${name}`,
  definition: 'Every library in the city is closed on these days.',
  panel: [panel],
})

/** A post whose days were all to come when it was written: every mark in it is as it was that day */
export const timelinePost = (): RequiredDataFromCollectionSlug<'posts'> => ({
  slug: TIMELINE_POST_SLUG,
  title: 'Timeline check',
  _status: 'published',
  publishedAt: fromNow(-25).toISOString(),
  content: root([
    p('The libraries close for five days. Pick a month to see the days.'),
    block('closures', {
      blockType: 'factTabs',
      tabs: [
        tab(
          'December',
          '3 days',
          timeline(
            [label(-9), 'next', 'Closed: Christmas Eve'],
            [label(-8), 'later', 'Closed: Christmas Day'],
            [label(-2), 'later', "Closed: New Year's Eve"],
          ),
        ),
        tab(
          'January',
          '2 days',
          timeline(
            [label(-1), 'later', "Closed: New Year's Day"],
            [label(16), 'later', 'Closed: Martin Luther King Jr. Day'],
          ),
        ),
      ],
    }),
  ]),
})

/** An event with one milestone of each kind, added today */
export const timelineEvent = (): RequiredDataFromCollectionSlug<'events'> => ({
  slug: TIMELINE_EVENT_SLUG,
  title: 'Timeline event check',
  _status: 'published',
  date: fromNow(30).toISOString(),
  content: root([
    p('How the day comes together.'),
    block('steps-to-the-day', {
      ...timeline(
        [label(-3), 'done', 'Volunteers meet'],
        [label(-2), 'later', 'Sign-up opens'],
        [label(2), 'cancelled', 'Practice run'],
        [label(5), 'moved', 'Supplies arrive'],
        [label(8), 'next', 'Supplies arrive, new day'],
        [label(20), 'later', 'Sign-up closes'],
        ['Not scheduled', 'conditional', 'A second day'],
      ),
    }),
  ]),
})
