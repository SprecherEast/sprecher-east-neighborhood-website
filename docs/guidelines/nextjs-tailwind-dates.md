# Next.js: dates and timezone

Part of the [Next.js and Tailwind patterns](nextjs-tailwind.md), split by topic (#1590); the other rules are in the entry.

## Dates and Timezone

The site timezone is configured via `SITE_TIMEZONE` env var (default: `America/Chicago`). All timezone logic lives in `src/platform/lib/timezone.ts` — never hardcode timezone strings elsewhere.

- **All date comparisons** (e.g., "upcoming" vs "past" events) must use the site timezone, not server-local time. The VPS runs UTC — `new Date().setHours(0,0,0,0)` gives midnight UTC, not midnight site time.
- Use `startOfToday()` from `src/platform/lib/timezone.ts` for "today" cutoffs in Payload queries
- Use `siteDay()` from `src/platform/lib/timezone.ts` for a day as `YYYY-MM-DD`, and `useSiteDay()` from `src/platform/ui/siteDay.client.ts` in a client component on a page that is kept between visits
- Use `SITE_TIMEZONE` from `src/platform/lib/timezone.ts` when you need the raw timezone string (e.g., for `toLocaleDateString`)
- **Day-only dates vs datetimes**: Payload stores day-only dates (`pickerAppearance: 'dayOnly'`) as midnight UTC (e.g., `2026-03-03T00:00:00.000Z`). When **displaying** these, use `timeZone: 'UTC'` so "March 3" doesn't render as "March 2". When displaying actual datetimes with time components, use `SITE_TIMEZONE`.
- `formatDateTime()` and `formatDateShort()` in `src/platform/lib/formatDateTime.ts` handle this automatically — they detect day-only timestamps (ending in `T00:00:00.000Z`) and use UTC, otherwise use the site timezone.
- `startOfToday()` converts the current site-local date to midnight UTC to match Payload's day-only storage format for correct query comparisons.
