import { createLocalReq, type PayloadRequest } from 'payload'
import { beforeAll, beforeEach, vi } from 'vitest'

import type { ItemId, RichTextValue, SuggestedItem, Suggestions } from '@/platform/lib'
import { FIXTURES } from '@/platform/lib/chart/fixtures'
import { parseChartSpec } from '@/platform/lib/chart/spec'
import { FILING } from '@/platform/lib/testing/suggestionsContractKit'
import { fromChartSpec } from '@/platform/richtext/editorial/chart'
import { chartToJsx } from '@/platform/richtext/editorial/chartMarkdown'
import { FACT_TABS_FIXTURE } from '@/platform/richtext/editorial/factTabsFixtures'
import { factTabsToJsx } from '@/platform/richtext/editorial/factTabsMarkdown'

import { bootPayload, createAccount, paragraph } from './inMemoryPayload'

/*
 * What the suggestion store's Payload tests share (#1871): Payload on in-memory SQLite, an admin to
 * make the categories, an agent account as the caller, an empty store for each case, and the
 * suggestions and Markdown the contract suite needs. A test using it mocks `next/cache`, since a
 * published item refreshes the site's pages.
 */

/** A body with every block a reviewer must read back: a chart, fact tabs holding a timeline, section tabs. */
const RICH = [
  '## What is planned',
  '',
  chartToJsx(fromChartSpec(parseChartSpec(FIXTURES.bars))),
  '',
  factTabsToJsx(FACT_TABS_FIXTURE),
  '',
  '<SectionTabs>',
  '<Tab label="Overview">',
  '',
  'Most of us would gain a shortcut.',
  '',
  '</Tab>',
  '<Tab label="The plan">',
  '',
  '- First',
  '- Second',
  '',
  '</Tab>',
  '</SectionTabs>',
  '',
  'See [the plan](https://example.org/plan).',
].join('\n')

/**
 * Markdown the store reads, Markdown it can't (a tag whose end can't be found), and Markdown with
 * every block a reviewer reads, which the store writes back exactly.
 */
export const MARKDOWN = {
  readable: 'A plain paragraph.',
  unreadable: 'Text <Chart type="bar" more text without an end',
  rich: RICH,
}

/** The nth suggestion's fields every event and post has: its own source id, fingerprint and title. */
export const suggestedItem = (n: number, categoryIds: readonly ItemId[]): SuggestedItem => ({
  title: `Suggestion ${n}`,
  slug: `suggestion-${n}`,
  summary: `Summary ${n}`,
  body: paragraph(`Text ${n}.`) as unknown as RichTextValue,
  categoryIds,
  imageId: null,
  sourceName: 'City of Madison',
  sourceUrl: `https://example.org/${n}`,
  externalId: `city:${n}`,
  contentHash: String(n).padStart(64, '0'),
  audience: ['everyone'],
})

/** Payload with an agent account as the caller, two categories, and a way to start each case empty. */
export async function bootSuggestionHarness(collection: 'posts' | 'events') {
  const { payload } = await bootPayload()
  await createAccount(payload, 'admin', 'ana')
  const agent = await createAccount(payload, 'agent', 'claude')
  const categoryIds = await Promise.all(
    ['parks', 'streets'].map(async (slug) => {
      const { id } = await payload.create({ collection: 'categories', data: { title: slug, slug } })
      return String(id)
    }),
  )
  return {
    payload,
    agent,
    categoryIds,
    /** The agent's own request: its access applies to what it creates. */
    request: () => createLocalReq({ user: agent }, payload),
    /** Deletes every item and version, so each case starts with an empty store. */
    async empty() {
      await payload.delete({
        collection,
        where: { id: { exists: true } },
        overrideAccess: true,
      })
    },
  }
}

/**
 * The cases of one test file on the store of suggested posts: Payload booted once, emptied before
 * each case, and the store `bind` gives for the agent's own request. Call `harness()` inside a
 * case, once Payload is booted.
 */
export function postSuggestionCases<Draft, Changes>(
  bind: (req: PayloadRequest) => Suggestions<SuggestedItem, Draft, Changes>,
) {
  let booted: Awaited<ReturnType<typeof bootSuggestionHarness>> | undefined
  const harness = () => {
    if (!booted) throw new Error('Payload is not booted yet')
    return booted
  }
  beforeAll(async () => {
    booted = await bootSuggestionHarness('posts')
  }, 60_000)
  beforeEach(async () => {
    await harness().empty()
  })
  const store = async () => bind(await harness().request())
  const suggestion = (n = 1) => suggestedItem(n, harness().categoryIds)
  /** The first suggestion's id, filed by the agent and published or held. */
  async function stored(publish: boolean) {
    const answer = await (await store()).intake.store(suggestion(), { ...FILING, publish })
    if (answer.status !== 'stored') throw new Error('not stored')
    return answer.id
  }
  return {
    harness,
    store,
    suggestion,
    stored,
    /**
     * A held suggestion with a staff draft saved over it, then published, and that draft's content
     * as Payload's draft read gives a version: its fields, under the item's id.
     */
    async publishedOverDraft(title: string) {
      const id = await stored(false)
      const { payload } = harness()
      const item = { collection: 'posts', id: Number(id), depth: 0, overrideAccess: true } as const
      await payload.update({ ...item, data: { title }, draft: true })
      const {
        docs: [saved],
      } = await payload.findVersions({
        collection: 'posts',
        where: { parent: { equals: Number(id) } },
        sort: '-updatedAt',
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      if (!saved) throw new Error('no draft saved')
      await payload.update({ ...item, data: { _status: 'published' } })
      return { id, draft: { ...saved.version, id: Number(id) } }
    },
    /**
     * Staff's draft saves of the item, each stamped with the same time, as a clock that stands
     * still does; a time after every save before them, so they are the latest.
     */
    async savedAtOneTime(id: string, titles: readonly string[]) {
      const later = Date.now() + 60_000
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(later)
      try {
        for (const title of titles)
          await harness().payload.update({
            collection: 'posts',
            id: Number(id),
            data: { title },
            draft: true,
            depth: 0,
            overrideAccess: true,
          })
      } finally {
        vi.useRealTimers()
      }
    },
  }
}
