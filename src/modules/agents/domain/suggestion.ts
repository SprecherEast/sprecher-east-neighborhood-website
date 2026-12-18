import { type ItemId, TITLE_MAX_LENGTH } from '@/platform/lib'
import { type CategoryLineage, MAX_CATEGORY_DEPTH } from '@/platform/lib/categorized'

/**
 * What an agent sends with `submitSuggestion` and `reportItem` (#336), and the rules that turn a
 * suggestion into an event's or a post's fields. Pure, so the MCP tools and their tests share it.
 */

/**
 * Size caps and formats on every argument, the same as the agents' contract in
 * `intelligence/schemas/` (#344), so one call can't store or process more than a real item needs.
 */
export const SUGGESTION_CAPS = {
  runId: 100,
  // Payload checks a title's length when an editor publishes, not when a draft is saved (#633), so
  // this cap is the only guard for a suggestion: a longer title would fail later, on publish
  title: TITLE_MAX_LENGTH,
  // Room for a long explainer with chart tags: the 2027 budget post is 4 to 5 KB (#640)
  bodyMarkdown: 12_000,
  cardSummary: 160,
  categorySlug: 100,
  categories: 2,
  venue: 200,
  address: 300,
  sourceName: 200,
  sourceUrl: 2_048,
  externalId: 200,
  summary: 1_000,
  evidenceItems: 5,
  evidenceSays: 500,
  flags: 20,
} as const

/** `intelligence/schemas/provenance.schema.json`: the source id, a colon, the source's own id. */
export const EXTERNAL_ID = /^[a-z0-9-]+:.+$/
/** sha256 of the candidate's substantive fields, lowercase hex. */
export const CONTENT_HASH = /^[a-f0-9]{64}$/
/** A date-time with seconds optional and a zone (`Z` or an offset). */
export const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/
/** `common.schema.json#/$defs/date`: a calendar day, with no time or zone. */
export const DATE = /^\d{4}-\d{2}-\d{2}$/
/**
 * `common.schema.json#/$defs/categorySlug`: a category's slug in the shared tree (#362), as
 * Payload's slug field makes it ("Sports & Recreation" becomes `sports--recreation`).
 */
export const CATEGORY_SLUG = /^[a-z0-9_-]+$/
/** An absolute http(s) link with no spaces. */
export const HTTP_URL = /^https?:\/\/[^\s]+$/

/** What an agent may flag about an item (`common.schema.json#/$defs/flag`). */
export const REVIEW_FLAGS = [
  'missing-date',
  'missing-time',
  'missing-location',
  'ambiguous-location',
  'similar-name',
  'unverified-claim',
  'conflicting-sources',
  'cancelled',
  'rescheduled',
  'past',
  'partisan',
  'prompt-injection',
  'needs-date',
  'wrong-offset',
  'image-candidate',
] as const

export const SUGGESTION_COLLECTIONS = ['events', 'posts'] as const

/** What an agent can report about a run, for an editor to look at. */
export const REVIEW_ITEM_KINDS = [
  { value: 'needs-review', label: 'Needs review' },
  { value: 'update', label: 'Update to existing content' },
  { value: 'cancel', label: 'Cancellation' },
  { value: 'rejected-invalid', label: 'Rejected as invalid' },
] as const

export type ReviewItemKind = (typeof REVIEW_ITEM_KINDS)[number]['value']

/** An event's day and its times, as the events collection stores them. */
export type EventSchedule = { date: string; timeStart: string | null; timeEnd: string | null }

/** The calendar day of an instant in a timezone, as `YYYY-MM-DD`. */
const dayIn = (instant: Date, timeZone: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone }).format(instant)

/** The time of an instant in a timezone, as events show it: "6:00 PM". */
const timeIn = (instant: Date, timeZone: string): string =>
  new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone }).format(instant)

/** A clock time given as minutes after midnight, as events show it: 1080 is "6:00 PM". */
export const clockText = (minutes: number): string => timeIn(new Date(minutes * 60_000), 'UTC')

/**
 * An event's day (midnight UTC, Payload's day-only format) and its start and end times in the
 * site timezone, from `startsAt` and `endsAt` (date-times with a zone, as the contract requires).
 * `allDay` gives no times; an end on another day is left out, since an event has one date.
 */
export function toEventSchedule(
  {
    startsAt,
    endsAt,
    allDay,
  }: { startsAt: string; endsAt?: string | null; allDay?: boolean | null },
  timeZone: string,
): EventSchedule {
  const start = new Date(startsAt)
  const day = dayIn(start, timeZone)
  const date = `${day}T00:00:00.000Z`
  if (allDay) return { date, timeStart: null, timeEnd: null }
  const end = endsAt ? new Date(endsAt) : null
  const sameDay = end !== null && dayIn(end, timeZone) === day
  return {
    date,
    timeStart: timeIn(start, timeZone),
    timeEnd: end && sameDay ? timeIn(end, timeZone) : null,
  }
}

/**
 * A suggestion's slug: its title in URL form, then the start of its content fingerprint, so two
 * items with the same title don't collide.
 */
export function toSuggestionSlug(title: string, contentHash: string): string {
  const words = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '')
  const suffix = contentHash
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 8)
  return [words || 'suggestion', suffix].filter(Boolean).join('-')
}

/**
 * A category as the default-image rule needs it: its parent and its own default image. By the
 * kernel's opaque `ItemId` in the use case (#1933); by number where a tool still reads stored ids.
 */
export type CategoryNode<Id = number> = {
  id: Id
  parentId: Id | null
  defaultImageId: Id | null
}

/** How far up the tree the rule looks: the categorized trait's own depth (#1932). */
export { MAX_CATEGORY_DEPTH }

/**
 * The image a suggestion gets (#363): the first chosen category's default image, or the nearest
 * one up its parents; then the same for the next category. Null when none has one, so the card
 * shows the site's placeholder until an editor picks an image.
 */
export function pickDefaultImage<Id>(
  chosen: readonly Id[],
  byId: ReadonlyMap<Id, CategoryNode<Id>>,
): Id | null {
  for (const start of chosen) {
    let node = byId.get(start)
    for (let depth = 0; node && depth < MAX_CATEGORY_DEPTH; depth++) {
      if (node.defaultImageId !== null) return node.defaultImageId
      node = node.parentId === null ? undefined : byId.get(node.parentId)
    }
  }
  return null
}

/**
 * The image a suggestion filed under `chosen` gets, from those categories and their parents as the
 * categorized trait's store reads them (`findLineage`): the same rule, `pickDefaultImage`.
 */
export const pickCategoryPicture = (
  chosen: readonly ItemId[],
  lineage: readonly CategoryLineage[],
): ItemId | null =>
  pickDefaultImage(
    chosen,
    new Map(
      lineage.map(({ id, parentId, defaultPicture }) => [
        id,
        { id, parentId, defaultImageId: defaultPicture },
      ]),
    ),
  )
