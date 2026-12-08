import type { SortOrder } from '@/platform/lib'

/**
 * The two event listings: upcoming (dated today or later in the site timezone) and past (dated
 * before today). A store of events applies the rule (the Payload adapter with `inScope` in data/scope.ts).
 */
export const EVENT_SCOPES = ['upcoming', 'past'] as const

export type EventScope = (typeof EVENT_SCOPES)[number]

/** Checks a scope coming from a URL or a client request. */
export function isEventScope(value: unknown): value is EventScope {
  return EVENT_SCOPES.some((scope) => scope === value)
}

/** How each listing runs by date: upcoming soonest first, past most recent first. */
export const EVENT_SCOPE_ORDER: Record<EventScope, SortOrder> = {
  upcoming: 'asc',
  past: 'desc',
}

/** Events per page in each listing, numbered pages and "Load more" alike. */
export const EVENT_PAGE_SIZE: Record<EventScope, number> = { upcoming: 12, past: 9 }

/**
 * Whether one event is past: dated before `today` (the event's day in UTC, `today` midnight UTC from
 * `startOfToday()`). The same rule a store applies to its listings (`inScope` in data/scope.ts), for an event in hand.
 */
export function isPastEvent(date: string, today: string): boolean {
  return date < today
}
