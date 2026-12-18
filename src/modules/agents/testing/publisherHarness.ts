import { expect } from 'vitest'

import type { ItemId, RichTextValue, SuggestedEvent, SuggestedItem } from '@/platform/lib'
import { documentHref } from '@/platform/lib/documentHref'
import { inMemoryCategoryStore } from '@/platform/lib/testing/inMemoryCategoryStore'

import { checkPublishedLive } from '../application/publisher/checkPublishedLive'
import {
  type PublisherClock,
  publishReviewedDrafts,
  type PublisherStores,
} from '../application/publisher/publishReviewedDrafts'
import type { LinkLanding, LinkVerdict } from '../domain/linkLanding'
import type { OAuthClient } from '../domain/oauth/types'
import type { PublishRuleSettings } from '../domain/ports'
import { REVIEWED } from '../domain/review.fixtures'
import { FILED_EVENT, FILED_POST, REVIEWER, reviewHarness, SCOUT } from './reviewHarness'

/**
 * The publisher's world (#1976): the review use cases' fakes (`reviewHarness`: the scout `10` that
 * files on its run `scout-1`, the separate reviewer `11`), with everything else the publisher reads
 * in place for an item to go live: the switch on with its category listed, the reviewer's client on
 * with `review`, an approved library picture, the site at `SITE` with no published page named (an
 * item live is served at its slug), and links that land. `ready` files a draft, gives it that picture and records a complete routine
 * review of it, so a test takes away one condition at a time. Every network answer is the fake link check's: no test reaches the network.
 */

/** An approved library picture's media id, and one from anywhere else. */
export const LIBRARY_PICTURE = '30'
export const OTHER_PICTURE = '31'

/** The page the drafts link to in their text. */
export const LINKED_PAGE = 'https://www.cityofmadison.com/streets/holiday-pickup'

/** The time of a pass, an hour after the harness's reviews are recorded, and the site's day then. */
export const CLOCK: PublisherClock = {
  now: new Date('2026-12-14T13:00:00.000Z'),
  today: '2026-12-14',
}

/** A body as the fake reads it from Markdown, with the editor's nodes the rules walk. */
export function bodyOf(markdown: string, ...nodes: unknown[]): RichTextValue {
  return { markdown, root: { type: 'root', children: nodes } } as unknown as RichTextValue
}

/** An editor link node to `url`. */
export const linkNode = (url: string) => ({
  type: 'paragraph',
  children: [{ type: 'link', fields: { linkType: 'custom', url }, children: [] }],
})

/** An editor link node to the site's own document `id` in `collection`, as the editor stores it. */
export const internalLinkNode = (collection: string | null, id: number | null) => ({
  type: 'paragraph',
  children: [
    {
      type: 'link',
      fields: { linkType: 'internal', doc: { relationTo: collection, value: id } },
      children: [],
    },
  ],
})

/** The site's own public address, as the publisher asks its paths. */
export const SITE = 'https://site.example'

/** A post a trusted City source publishes, linking to `LINKED_PAGE`. */
export const POST: SuggestedItem = {
  ...FILED_POST,
  body: bodyOf(`Pickup moves [one day later](${LINKED_PAGE}).`, linkNode(LINKED_PAGE)),
}

/** An event of the City's parks, six days after the pass's day. */
export const EVENT: SuggestedEvent = {
  ...FILED_EVENT,
  body: POST.body,
  externalId: 'madison-parks-events:tree-lighting',
  sourceName: 'Madison Parks',
  sourceUrl: 'https://www.cityofmadison.com/parks/events/tree-lighting',
}

/** The `n`th distinct post a trusted City source publishes. */
export const postNumber = (n: number): SuggestedItem => ({
  ...POST,
  title: `${POST.title} ${n}`,
  slug: `${POST.slug}-${n}`,
  externalId: `city-streets-holiday-collection:2026-12-${String(n).padStart(2, '0')}`,
  contentHash: String(n).padStart(64, '0'),
})

/** A later time, `minutes` after the harness's pass. */
export const minutesLater = (minutes: number) => ({
  now: new Date(CLOCK.now.getTime() + minutes * 60_000),
  today: CLOCK.today,
})

/** A later time, `hours` after the harness's pass. */
export const hoursLater = (hours: number) => minutesLater(hours * 60)

export type PublisherHarness = ReturnType<typeof publisherHarness>

export function publisherHarness() {
  const world = reviewHarness()
  const settings: PublishRuleSettings = { switchOn: true, categories: ['trash-recycling'] }
  const clients = new Map<ItemId, OAuthClient[]>([
    [
      REVIEWER.id,
      [
        {
          id: '1',
          clientId: 'mcp_reviewer',
          name: 'Claude reviewer',
          redirectUris: [],
          enabled: true,
          agentId: REVIEWER.id,
          scopes: ['read', 'review'],
          expiresAt: null,
        },
      ],
    ],
  ])
  const agents = new Set<ItemId>([SCOUT.id, REVIEWER.id])
  const approved = new Set<ItemId>([LIBRARY_PICTURE])
  /** The verdict each address gets, `lands` unless a test says otherwise. */
  const verdicts = new Map<string, Partial<LinkLanding> & { verdict: LinkVerdict }>()
  const asked: string[][] = []
  /** Where each published document of the site lives, by `collection:id`. */
  const sitePages = new Map<string, string>()
  const network = { fails: false }

  const stores: PublisherStores = {
    settings: { read: async () => ({ ...settings, categories: [...settings.categories] }) },
    reviews: world.reviews,
    reviewers: { clientsActingAs: async (account) => clients.get(account) ?? [] },
    accounts: { isAgent: async (id) => agents.has(id) },
    desks: { posts: world.posts.desk, events: world.events.desk },
    runLog: world.runLog,
    categories: inMemoryCategoryStore([{ id: 'c1', slug: 'trash-recycling', title: 'Trash' }]),
    pictures: { isApproved: async (id) => approved.has(id) },
    site: {
      origin: SITE,
      publishedPath: async (collection, id) => sitePages.get(`${collection}:${id}`) ?? null,
      // Where the site serves an item: its slug under its collection, while it is live
      itemPath: async (collection, id) => {
        const item = await deskOf(collection).read(id)
        return item?.state.liveStatus === 'published' && item.slug
          ? documentHref(collection, item.slug)
          : null
      },
    },
    links: {
      async check(urls) {
        asked.push([...urls])
        if (network.fails) throw new Error('the check failed')
        return urls.map((url) => ({ url, verdict: 'lands' as const, ...verdicts.get(url) }))
      },
    },
  }

  const deskOf = (collection: 'posts' | 'events') =>
    collection === 'posts' ? world.posts.desk : world.events.desk

  /** The item as the store holds it now. */
  const read = (id: ItemId, collection: 'posts' | 'events' = 'posts') => deskOf(collection).read(id)

  /**
   * Files `suggestion` on the scout's run, places the library picture as its cover and link
   * preview, and records the reviewer's complete routine review of that version at noon. Its id.
   */
  async function ready(
    suggestion: SuggestedItem | SuggestedEvent = POST,
    { picture = LIBRARY_PICTURE as string | null, run = 'scout-1' } = {},
  ): Promise<ItemId> {
    const collection = 'day' in suggestion ? 'events' : 'posts'
    const id = await world.file(suggestion, run)
    await deskOf(collection).saveDraft(
      id,
      { coverId: picture, previewImageId: picture },
      { decision: 'Pictures set by the AI agent that filed it.', versionOnly: false },
    )
    const recorded = await world.record(await world.inputFor(id, collection))
    if (!('status' in recorded)) throw new Error(`The review was refused: ${recorded.refused}`)
    return id
  }

  /** One pass at `clock`. */
  const pass = (clock: PublisherClock = CLOCK) => publishReviewedDrafts(stores, clock)

  /** One pass of live checks at `clock` (#1977). */
  const checkLive = (clock: PublisherClock = CLOCK) => checkPublishedLive(stores, clock.now)

  /** The review of the item `id`, as the fake keeps it now (the newest one). */
  const reviewOf = (id: ItemId) => world.reviews.reviews.filter((r) => r.item === id).at(-1)

  return {
    ...world,
    settings,
    clients,
    agents,
    approved,
    verdicts,
    asked,
    sitePages,
    network,
    stores,
    read,
    ready,
    pass,
    checkLive,
    reviewOf,
  }
}

/** The item stayed a draft, its review was held with `reason`, and its record says why. */
export async function expectHeld(
  h: PublisherHarness,
  id: ItemId,
  reason: string,
  collection: 'posts' | 'events' = 'posts',
) {
  const pass = await h.pass()
  const review = h.reviewOf(id)
  expect(pass.held).toContain(review?.id)
  expect(review).toMatchObject({ status: 'held', decidedAt: CLOCK.now.toISOString() })
  expect(review?.reasons).toContain(reason)
  const item = await h.read(id, collection)
  expect(item?.state.liveStatus).toBe('draft')
  expect(item?.state.moderationStatus).toBe('suggested')
  return item
}

/** `count` reviews the publisher settled as published at `at`, as earlier passes leave them. */
export function publishedEarlier(h: PublisherHarness, count: number, at: string) {
  for (let i = 0; i < count; i += 1) {
    h.reviews.reviews.push({
      ...(h.reviews.reviews[0] ?? {
        collection: 'posts',
        title: 'Earlier',
        version: 'v',
        judgment: REVIEWED,
        reviewer: REVIEWER.id,
        filingRun: '1',
        at,
      }),
      id: `earlier-${i}`,
      item: `earlier-${i}`,
      status: 'published',
      decidedAt: at,
      reasons: [],
      attempts: 0,
      liveCheck: null,
      liveCheckedAt: null,
      liveCheckTries: 0,
    })
  }
}
