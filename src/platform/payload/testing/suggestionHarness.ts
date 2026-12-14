import { createLocalReq } from 'payload'

import type { ItemId, RichTextValue, SuggestedItem } from '@/platform/lib'
import { FIXTURES } from '@/platform/lib/chart/fixtures'
import { parseChartSpec } from '@/platform/lib/chart/spec'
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
