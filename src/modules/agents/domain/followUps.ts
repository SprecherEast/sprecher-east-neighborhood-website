import type { ItemId } from '@/platform/lib'
import type {
  PublishedMilestone,
  PublishedTimeline,
  TimelineCollection,
} from '@/platform/lib/publishedTimeline'

/*
 * The follow-ups list (#2284): what on the site needs another look, and when. A milestone of a
 * published timeline is on it by itself; anything else, such as a figure a city publishes once a
 * year, is added by an agent or by staff. Here are its words and the rules that need no storage:
 * what is due, which dates passed, and how the list follows the timelines.
 */

/** The collection's slug, and the table's name with underscores. */
export const FOLLOW_UPS = 'follow-ups'

/** The content types a follow-up can belong to. */
export const FOLLOW_UP_COLLECTIONS = ['posts', 'events', 'pages'] as const
export type FollowUpCollection = (typeof FOLLOW_UP_COLLECTIONS)[number]

/** Whether a follow-up can belong to this content type. */
export const isFollowUpCollection = (slug: string): slug is FollowUpCollection =>
  (FOLLOW_UP_COLLECTIONS as readonly string[]).includes(slug)

export const FOLLOW_UP_STATUSES = ['open', 'handled'] as const
export type FollowUpStatus = (typeof FOLLOW_UP_STATUSES)[number]

/** The longest each text may be. */
export const FOLLOW_UP_CAPS = { check: 200, lookAt: 500, expected: 120, note: 1000 } as const

/** Whether `value` is an address a follow-up may send its reader to: https, and not too long. */
export const isLookAt = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= FOLLOW_UP_CAPS.lookAt &&
  /^https:\/\/[^\s]+$/i.test(value)

/** How many follow-ups one call may save. */
export const MAX_SAVED_AT_ONCE = 50

/** The post, event or page a follow-up belongs to. */
export type FollowUpItem = { collection: FollowUpCollection; id: ItemId }

/** What a follow-up says. Days are `YYYY-MM-DD`. */
export type NewFollowUp = {
  check: string
  lookAt: string
  nextLook: string
  expected: string | null
  item: FollowUpItem | null
  note: string | null
}

/** What a timeline's own follow-up also keeps: which milestone it is, and the last day it covers. */
export type TimelineFollowUp = NewFollowUp & { milestone: string; lastDay: string | null }

/** One a published milestone asks for, and whether its address is the milestone's own link. */
export type WantedFollowUp = TimelineFollowUp & { ownLink: boolean }

/** What a timeline's own follow-up takes from its milestone, and follows when that is corrected. */
export type MilestoneFacts = Pick<TimelineFollowUp, 'lookAt' | 'lastDay'>

/** A timeline's own follow-up as the list keeps it. */
export type StoredTimelineFollowUp = MilestoneFacts & { id: ItemId; milestone: string }

/** An open follow-up as the store reads it, with what a visitor sees of its item. */
export type OpenFollowUp = Omit<NewFollowUp, 'item'> & {
  id: ItemId
  /** Title and path are `null` while the item isn't published. */
  item: (FollowUpItem & { title: string | null; path: string | null }) | null
  /** Set only on a timeline's own follow-up. */
  milestone: string | null
  lastDay: string | null
  lastLookedAt: string | null
}

/** An open follow-up as the list gives it on a day. */
export type ListedFollowUp = Omit<OpenFollowUp, 'milestone' | 'lastDay'> & {
  /** Its next look is today or earlier. */
  due: boolean
  fromTimeline: boolean
  /** A timeline date that is over, and nobody has said on the page what came of it. */
  passed: boolean
}

/**
 * The open follow-ups on `today`, the longest waiting first, so what is due leads. A timeline's date
 * counts as passed the day after the last day it covers.
 */
export const listFollowUps = (open: readonly OpenFollowUp[], today: string): ListedFollowUp[] =>
  open
    .map(({ milestone, lastDay, ...followUp }) => ({
      ...followUp,
      due: followUp.nextLook <= today,
      fromTimeline: milestone !== null,
      passed: lastDay !== null && lastDay < today,
    }))
    .sort((a, b) => a.nextLook.localeCompare(b.nextLook))

const plain = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase()

/** What makes two open follow-ups the same: the same item and the same words to check. */
export const sameFollowUpKey = ({ item, check }: Pick<NewFollowUp, 'item' | 'check'>): string =>
  JSON.stringify([item?.collection ?? null, item?.id ?? null, plain(check)])

/** Names one milestone of one item. Its wording is its identity, since an editor may move it. */
const milestoneKey = (
  { collection, id }: { collection: TimelineCollection; id: ItemId },
  { label, title }: PublishedMilestone,
): string => [collection, id, plain(label), plain(title)].join('|')

/** The address of a milestone's own link, a path on the site joined to it; `null` for none. */
function linkOf({ link }: PublishedMilestone, siteUrl: string): string | null {
  const address = link && /^\/(?!\/)/.test(link) ? `${siteUrl}${link}` : link
  return isLookAt(address) ? address : null
}

const cut = (text: string, max: number) =>
  text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`

/** The follow-ups the published timelines ask for: one for each milestone nobody has settled. */
export function followUpsOfTimelines(
  timelines: readonly PublishedTimeline[],
  { today, siteUrl }: { today: string; siteUrl: string },
): WantedFollowUp[] {
  const wanted = new Map<string, WantedFollowUp>()
  for (const { collection, id, path, milestones } of timelines) {
    for (const milestone of milestones.filter(({ settled }) => !settled)) {
      const key = milestoneKey({ collection, id }, milestone)
      const { label, title, days } = milestone
      const link = linkOf(milestone, siteUrl)
      wanted.set(key, {
        milestone: key,
        check: cut(label ? `${label}: ${title}` : title, FOLLOW_UP_CAPS.check),
        lookAt: link ?? `${siteUrl}${path}`,
        ownLink: link !== null,
        // A date nobody can read is due at once, so someone sets the day to look
        nextLook: days?.lookOn ?? today,
        expected: label ? cut(label, FOLLOW_UP_CAPS.expected) : null,
        item: { collection, id },
        note: null,
        lastDay: days?.until ?? null,
      })
    }
  }
  return [...wanted.values()]
}

/** Whether an address is a page of the site at `siteUrl`. */
const isOnSite = (address: string, siteUrl: string) => address.startsWith(`${siteUrl}/`)

/**
 * What a stored row takes from its milestone as it reads now. The milestone's own link always wins.
 * With none, the item's page replaces only an older address of the site: an address elsewhere may be
 * one that someone found, so it is kept, also when it was a link the editor has since taken out.
 */
const factsNow = (
  wanted: WantedFollowUp,
  stored: MilestoneFacts,
  siteUrl: string,
): MilestoneFacts => ({
  lookAt: wanted.ownLink || isOnSite(stored.lookAt, siteUrl) ? wanted.lookAt : stored.lookAt,
  lastDay: wanted.lastDay,
})

/** What one pass has to change on the list. */
export type TimelineSyncPlan = {
  add: TimelineFollowUp[]
  correct: { id: ItemId; facts: MilestoneFacts }[]
  remove: ItemId[]
}

/**
 * How the list catches up with the timelines: what to add, which stored rows to let go because
 * their milestone was changed, settled, or is no longer on a published item, and which to
 * correct. A row whose milestone still stands keeps its day, its note and its being handled.
 */
export function planTimelineSync(
  wanted: readonly WantedFollowUp[],
  stored: readonly StoredTimelineFollowUp[],
  siteUrl: string,
): TimelineSyncPlan {
  const asked = new Map(wanted.map((each) => [each.milestone, each]))
  const have = new Set(stored.map(({ milestone }) => milestone))
  const plan: TimelineSyncPlan = {
    add: wanted
      .filter(({ milestone }) => !have.has(milestone))
      .map(({ ownLink: _ownLink, ...followUp }) => followUp),
    correct: [],
    remove: [],
  }
  for (const row of stored) {
    const milestone = asked.get(row.milestone)
    if (!milestone) {
      plan.remove.push(row.id)
      continue
    }
    const facts = factsNow(milestone, row, siteUrl)
    if (facts.lookAt !== row.lookAt || facts.lastDay !== row.lastDay) {
      plan.correct.push({ id: row.id, facts })
    }
  }
  return plan
}
