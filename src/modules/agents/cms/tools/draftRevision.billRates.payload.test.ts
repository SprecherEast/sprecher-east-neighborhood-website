import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { block, p, root } from '@/platform/lib/lexicalNodes'
import { FACT_TABS_FIXTURE } from '@/platform/richtext/editorial/factTabsFixtures'

import {
  bootPublishOnRequest,
  type PublishOnRequestHarness,
} from '../../testing/publishOnRequestHarness'
import { revisionFixtures } from '../../testing/revisionFixtures'

// A save refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/**
 * The rates of a live post's tax bill on the owner's word (#2285) over real MCP requests to Payload
 * on in-memory SQLite: they are drafted, `publishItem` makes them live, and nothing else of the post
 * changes. What the walk finds and refuses: `domain/billRates.test.ts`.
 */

let h: PublishOnRequestHarness

beforeAll(async () => {
  h = await bootPublishOnRequest()
}, 60_000)

beforeEach(async () => {
  await h.setSwitch(false)
  await h.setClientScopes(['read', 'suggest', 'publish'])
})

const { liveItem, live, latest, revise } = revisionFixtures(() => h)

const COUNTY = { label: 'Dane County budget', url: 'https://example.org/county' }

const YEARS = [
  { year: 2026, label: '2026 rates', averageHome: 481300, schools: 8.7, city: 7, county: 2.4 },
  { year: 2027, label: '2027 rates', averageHome: 500300, city: 6.9 },
]

/** A post with its tax bill where editors put it: in the panel of one of its fact tabs. */
const content = () => {
  const [first, ...rest] = FACT_TABS_FIXTURE.tabs ?? []
  const bill = { blockType: 'billShare', intro: 'Based on an average home.', years: YEARS }
  return root([
    p('The budget is adopted.'),
    block('bill-tabs', {
      blockName: '',
      blockType: 'factTabs',
      tabs: [{ ...first, panel: [bill] }, ...rest],
    }),
  ])
}

type Stored = { root: { children: { fields: { tabs: { panel: { years: unknown[] }[] }[] } }[] } }

/** The stored years of the post's tax bill. */
const yearsOf = (post: Record<string, unknown>) =>
  (post.content as Stored).root.children[1]?.fields.tabs[0]?.panel[0]?.years

/** The stored text with its tax bill's years taken out: all that must stay as it was. */
const withoutYears = (post: Record<string, unknown>) =>
  JSON.parse(JSON.stringify(post.content), (key, value) => (key === 'years' ? undefined : value))

describe('the rates of a live post’s tax bill', () => {
  it('are drafted, then go live with publishItem, everything else as it was', async () => {
    const item = await liveItem('posts', { content: content() })
    const before = await live('posts', item.id)

    expect(
      await h.answerOf('draftRevision', {
        ...item,
        changes: {
          billRates: { year: 2027, schools: 8.9, county: 2.3, matc: 0.6, sources: [COUNTY] },
        },
      }),
    ).toMatchObject({
      status: 'revision-drafted',
      changed: ['billRates'],
      differsFromLive: ['content'],
    })
    expect(yearsOf(await live('posts', item.id))).toEqual(yearsOf(before))
    expect(await latest('posts', item.id)).toMatchObject({ _status: 'draft' })

    await h.answerOf('publishItem', item)
    const after = await live('posts', item.id)
    expect(yearsOf(after)).toMatchObject([
      YEARS[0] as object,
      {
        ...YEARS[1],
        schools: 8.9,
        county: 2.3,
        matc: 0.6,
        sources: [{ linkLabel: COUNTY.label, linkUrl: COUNTY.url }],
      },
    ])
    expect(withoutYears(after)).toEqual(withoutYears(before))
  })

  it.each([
    ['a post with no tax bill', {}, { year: 2027, county: 2.3 }, 'no tax bill'],
    ['a year the bill does not have', { content: content() }, { year: 2031, city: 7 }, 'for 2031'],
    ['a rate that is not above zero', { content: content() }, { year: 2027, city: 0 }, '>0'],
  ])('are refused on %s, and nothing is saved', async (_, extra, billRates, says) => {
    const item = await liveItem('posts', extra)
    const result = await revise(item, { billRates })
    expect(result.isError).toBe(true)
    expect(result.text).toContain(says)
    expect(await latest('posts', item.id)).toMatchObject({ _status: 'published' })
  })
})
