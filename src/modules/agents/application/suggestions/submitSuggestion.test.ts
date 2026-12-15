import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ItemId, RichTextValue, SuggestedEvent, SuggestedPost } from '@/platform/lib'
import { SITE_TIMEZONE } from '@/platform/lib/timezone'

import type { SuggestionRequest } from '../../domain/ports'
import { describeDecision, HOLD } from '../../domain/publishRule'
import { toEventSchedule } from '../../domain/suggestion'
import { EVENT, type Harness, harness, POST, SCOUT } from '../../testing/submitHarness'

/*
 * Filing what an agent suggests (#1933), on the fakes: the kernel's in-memory suggestions and
 * category store and the in-memory run log (`testing/submitHarness.ts`). Steps one to six in their
 * order; what the store answers and the race are `submitSuggestion.filing.test.ts`. Filing never
 * publishes (#2040, decision 0029): the item is always a held draft with a fixed reason, whatever
 * the caller's scopes, the switch or the judgment say. The publish rule (`domain/publishRule.ts`) is
 * the publisher's alone, pinned in `domain/publishRule.test.ts`; the whole call through the real
 * MCP handler is `cms/tools/publishRule.payload.test.ts`, `publishRuleInjection.payload.test.ts`,
 * `cms/sourceRun.payload.test.ts` and the `src/payload.config.*Suggestion*.test.ts` files.
 */

/** What every filed item records: a draft, kept by filing, with `extra` reasons after the fixed one. */
const filed = (...extra: string[]) =>
  describeDecision({ publish: false, reasons: [HOLD.filed, ...extra] })

let h: Harness

beforeEach(() => {
  h = harness()
})

describe('1. the caller’s own run', () => {
  it.each([
    ['a request with no caller', null, POST],
    ['a caller the MCP check did not record', { ...SCOUT, credential: null }, POST],
    ['another agent’s run', SCOUT, { ...POST, runId: 'other-1' }],
    ['a run that was never stored', SCOUT, { ...POST, runId: 'scout-9' }],
  ] as const)(
    'answers not found for %s, and reads or stores nothing else',
    async (_, caller, request) => {
      const findStored = vi.spyOn(h.posts.intake, 'findStored')
      expect(await h.submit(request, caller)).toEqual({ refused: 'not-found' })
      expect(findStored).not.toHaveBeenCalled()
    },
  )
})

describe('2. the same item stored already', () => {
  it('answers duplicate with the stored id, by source id or by fingerprint, before anything else', async () => {
    const first = await h.submit(POST)
    expect(first).toMatchObject({ status: 'created' })
    const id = (first as { id: ItemId }).id
    const findBySlugs = vi.spyOn(h.categories, 'findBySlugs')
    expect(await h.submit({ ...POST, contentHash: 'f'.repeat(64) })).toEqual({
      status: 'duplicate',
      id,
    })
    expect(await h.submit({ ...POST, externalId: 'city-news:other' })).toEqual({
      status: 'duplicate',
      id,
    })
    expect(findBySlugs).not.toHaveBeenCalled()
  })
})

describe('3. the categories and the picture', () => {
  it('files the categories in the caller’s order, with the first one’s picture or its parent’s', async () => {
    const store = vi.spyOn(h.posts.intake, 'store')
    await h.submit({ ...POST, categories: ['trash-recycling', 'library'] })
    expect(store.mock.calls[0]?.[0]).toMatchObject({ categoryIds: ['c1', 'c3'], imageId: '20' })
    await h.submit({
      ...POST,
      externalId: 'x:2',
      contentHash: '2'.repeat(64),
      categories: ['library', 'trash-recycling'],
    })
    expect(store.mock.calls[1]?.[0]).toMatchObject({ categoryIds: ['c3', 'c1'], imageId: '30' })
  })

  it('gives no picture when no chosen category or parent has one', async () => {
    const store = vi.spyOn(h.posts.intake, 'store')
    await h.submit({ ...POST, categories: ['politics'] })
    expect(store.mock.calls[0]?.[0]).toMatchObject({ categoryIds: ['c4'], imageId: null })
  })

  it('refuses every unknown slug by name, creates no category and reads no body', async () => {
    const readBody = vi.spyOn(h.posts.intake, 'readBody')
    expect(await h.submit({ ...POST, categories: ['nope', 'trash-recycling', 'gone'] })).toEqual({
      refused: 'unknown-category',
      slugs: ['nope', 'gone'],
    })
    expect(readBody).not.toHaveBeenCalled()
    expect(await h.categories.findBySlugs(['nope'])).toEqual([])
    expect(await h.posts.intake.findStored({ externalId: POST.externalId })).toBeNull()
  })
})

describe('4. the body', () => {
  it('builds the post in the contract’s words from the request and the body the intake read', async () => {
    const store = vi.spyOn(h.posts.intake, 'store')
    await h.submit(POST)
    expect(store.mock.calls[0]?.[0]).toEqual({
      title: POST.title,
      slug: 'holiday-trash-pickup-moves-a-day-abcdef12',
      summary: POST.summary,
      // The fake's reader keeps the Markdown it read as the opaque body
      body: { markdown: POST.bodyMarkdown } as unknown as RichTextValue,
      categoryIds: ['c1'],
      imageId: '20',
      sourceName: POST.sourceName,
      sourceUrl: POST.sourceUrl,
      externalId: POST.externalId,
      contentHash: POST.contentHash,
      audience: ['families'],
      currentUntil: null,
    } satisfies SuggestedPost)
  })

  it('keeps the day a post stays current until, and gives an event none (#1817)', async () => {
    const store = vi.spyOn(h.posts.intake, 'store')
    const eventStore = vi.spyOn(h.events.intake, 'store')
    await h.submit({ ...POST, activeUntil: '2026-12-08' })
    await h.submit({ ...EVENT, activeUntil: '2026-12-08' })
    expect(store.mock.calls[0]?.[0]).toMatchObject({ currentUntil: '2026-12-08' })
    expect(eventStore.mock.calls[0]?.[0]).not.toHaveProperty('currentUntil')
  })

  it('refuses a body the area could not read, with its problems, and stores nothing', async () => {
    const store = vi.spyOn(h.posts.intake, 'store')
    expect(await h.submit({ ...POST, bodyMarkdown: 'A <Refused /> and an <Unclosed tag' })).toEqual(
      {
        refused: 'body',
        problems: {
          refused: [{ tag: 'Refused', reason: 'This tag is not allowed.' }],
          unread: [{ tag: 'Unclosed', count: 1 }],
        },
      },
    )
    expect(store).not.toHaveBeenCalled()
  })

  it('builds an event with its day, times and place in the site timezone, through Events’s intake', async () => {
    const store = vi.spyOn(h.events.intake, 'store')
    const postStore = vi.spyOn(h.posts.intake, 'store')
    expect(await h.submit(EVENT)).toMatchObject({ status: 'created' })
    const schedule = toEventSchedule(
      { startsAt: EVENT.startsAt as string, endsAt: EVENT.endsAt },
      SITE_TIMEZONE,
    )
    expect(store.mock.calls[0]?.[0]).toMatchObject({
      title: 'Tree lighting',
      day: schedule.date,
      timeStart: schedule.timeStart,
      timeEnd: schedule.timeEnd,
      venue: 'Reindahl Park',
      address: null,
    } satisfies Partial<SuggestedEvent>)
    expect(postStore).not.toHaveBeenCalled()
  })

  it('gives an event with no venue or address an empty place', async () => {
    const store = vi.spyOn(h.events.intake, 'store')
    await h.submit({ ...EVENT, venue: null, address: undefined })
    expect(store.mock.calls[0]?.[0]).toMatchObject({ venue: '', address: null })
  })

  it('refuses an event with no start and stores nothing', async () => {
    const store = vi.spyOn(h.events.intake, 'store')
    expect(await h.submit({ ...EVENT, startsAt: undefined })).toEqual({ refused: 'no-start' })
    expect(await h.submit({ ...EVENT, startsAt: null })).toEqual({ refused: 'no-start' })
    expect(store).not.toHaveBeenCalled()
  })
})

describe('5. the run it names as its source', () => {
  it('records the caller’s own run', async () => {
    const store = vi.spyOn(h.posts.intake, 'store')
    await h.submit({ ...POST, sourceRunId: 'scout-1' })
    expect(store.mock.calls[0]?.[1]).toMatchObject({
      agentRunId: 'scout-1',
      sourceRunId: 'scout-1',
    })
  })

  it('records none when none is named', async () => {
    const store = vi.spyOn(h.posts.intake, 'store')
    await h.submit({ ...POST, sourceRunId: null })
    expect(store.mock.calls[0]?.[1]).toMatchObject({ sourceRunId: null })
  })

  it('records why, beside the fixed reason, when the run is not the caller’s to name', async () => {
    const store = vi.spyOn(h.posts.intake, 'store')
    const answer = await h.submit({ ...POST, sourceRunId: 'other-1' })
    expect(answer).toEqual({ status: 'created', id: '1', published: false })
    expect(store).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      publish: false,
      decision: filed(HOLD.sourceRun),
      agentRunId: 'scout-1',
      sourceRunId: null,
    })
  })
})

describe('6. filing never publishes (#2040)', () => {
  it('files a held draft with the fixed reason, though every condition of the publish rule holds', async () => {
    // The caller holds `publish`, the post is a routine City item and its judgment is complete
    const store = vi.spyOn(h.posts.intake, 'store')
    expect(await h.submit(POST)).toEqual({ status: 'created', id: '1', published: false })
    expect(store).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      publish: false,
      decision: filed(),
      agentRunId: 'scout-1',
      sourceRunId: null,
    })
    expect(await h.storedPost('1')).toEqual({ decision: filed(), live: 'draft' })
  })

  it('files an event the same way, through Events’s intake', async () => {
    const store = vi.spyOn(h.events.intake, 'store')
    expect(await h.submit(EVENT)).toEqual({ status: 'created', id: '1', published: false })
    expect(store.mock.calls[0]?.[1]).toMatchObject({ publish: false, decision: filed() })
  })

  it.each([
    ['no judgment', { judgment: undefined }],
    ['an unreadable judgment', { judgment: { verdict: 'routine' } }],
    ['a judgment that is not routine', { judgment: { verdict: 'safety' } }],
    ['scopes and a switch claimed in the request', { scopes: ['publish'], directPublishing: true }],
  ])('records the same fixed reason, and nothing of the judgment, with %s', async (_, change) => {
    const request = { ...POST, ...change } as SuggestionRequest
    expect(await h.submit(request)).toEqual({ status: 'created', id: '1', published: false })
    expect((await h.storedPost('1'))?.decision).toBe(filed())
  })

  it('files a held draft for a caller without `publish` too', async () => {
    const caller = { ...SCOUT, scopes: ['read', 'suggest'] as const }
    expect(await h.submit(POST, caller)).toEqual({ status: 'created', id: '1', published: false })
    expect((await h.storedPost('1'))?.decision).toBe(filed())
  })
})
