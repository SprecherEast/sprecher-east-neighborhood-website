/**
 * Timezone utilities for the site.
 *
 * SITE_TIMEZONE is read from the SITE_TIMEZONE env var, defaulting to
 * America/Chicago (Central Time). This is the single source of truth —
 * all date formatting and comparison helpers import from here.
 *
 * The VPS runs UTC, so all date comparisons for "today" must explicitly
 * target the site timezone to avoid off-by-one-day errors.
 */

export const SITE_TIMEZONE = process.env.SITE_TIMEZONE || 'America/Chicago'

/**
 * Human label for the site timezone, e.g. "Central Time" for America/Chicago.
 * Used next to event times, which are entered as plain text in site-local time.
 */
export function siteTimeZoneLabel(): string {
  const part = new Intl.DateTimeFormat('en-US', {
    timeZone: SITE_TIMEZONE,
    timeZoneName: 'longGeneric',
  })
    .formatToParts(new Date())
    .find((p) => p.type === 'timeZoneName')
  return part?.value ?? SITE_TIMEZONE
}

/**
 * The calendar day (`YYYY-MM-DD`) it is at `now` in the site's time zone. The browser has no access to
 * the site's setting, so a client component passes the zone the server gave it. It is put together from
 * its parts because browsers don't agree on how any one locale writes a whole date.
 */
export function siteDay(now: Date = new Date(), timeZone: string = SITE_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type: 'year' | 'month' | 'day') => parts.find((p) => p.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

/**
 * Returns an ISO string representing the start of today in the site timezone.
 *
 * Event dates are stored as day-only (midnight UTC, e.g. "2026-03-03T00:00:00.000Z").
 * To determine if an event is "today or later" we need to know what date it is
 * right now in the site timezone, then compare against that date at midnight UTC
 * (matching how Payload stores day-only dates).
 */
export function startOfToday(): string {
  return `${siteDay()}T00:00:00.000Z`
}
