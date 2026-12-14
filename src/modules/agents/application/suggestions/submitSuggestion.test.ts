import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ItemId, RichTextValue, SuggestedEvent, SuggestedItem } from '@/platform/lib'
import { SITE_TIMEZONE } from '@/platform/lib/timezone'

import type { SuggestionRequest } from '../../domain/ports'
import { describeDecision, HOLD } from '../../domain/publishRule'
import { toEventSchedule } from '../../domain/suggestion'
import { EVENT, type Harness, harness, ON, POST, SCOUT } from '../../testing/submitHarness'

/*
 * Filing what an agent suggests (#1933), on the fakes: the kernel's in-memory suggestions and
 * category store, the in-memory run log and a settings store the test sets (`testing/submitHarness.ts`). Steps
 * one to six in their order; what the store answers, the race and each fallback to the held draft
 * are `submitSuggestion.filing.test.ts`. The publish rule itself runs for real
 * (`domain/publishRule.ts`): its conditions are pinned in `domain/publishRule.test.ts`, and the whole
 * call through the real MCP handler in `cms/tools/publishRule.payload.test.ts`,
 * `publishRuleInjection.payload.test.ts`, `cms/sourceRun.payload.test.ts` and the
 * `src/payload.config.*Suggestion*.test.ts` files.
 */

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
      expect(h.settings.read).not.toHaveBeenCalled()
    },
  )
})

describe('2. the same item stored already', () => {
  it('answers duplicate with the stored id, by source id or by fingerprint, before anything else', async () => {
    const first = await h.submit(POST)
    expect(first).toMatchObject({ status: 'created' })
    const id = (first as { id: ItemId }).id
    const findBySlugs = vi.spyOn(h.categories, 'findBySlugs')
    h.settings.read.mockClear()
    expect(await h.submit({ ...POST, contentHash: 'f'.repeat(64) })).toEqual({
      status: 'duplicate',
      id,
    })
    expect(await h.submit({ ...POST, externalId: 'city-news:other' })).toEqual({
      status: 'duplicate',
      id,
    })
    expect(findBySlugs).not.toHaveBeenCalled()
    expect(h.settings.read).not.toHaveBeenCalled()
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
    } satisfies SuggestedItem)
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

  it('holds the item, unasked of the rule, when the run is not the caller’s to name', async () => {
    const store = vi.spyOn(h.posts.intake, 'store')
    const answer = await h.submit({ ...POST, sourceRunId: 'other-1' })
    expect(answer).toEqual({ status: 'created', id: '1', published: false })
    expect(h.settings.read).not.toHaveBeenCalled()
    expect(store).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      publish: false,
      decision: describeDecision({ publish: false, reasons: [HOLD.sourceRun] }),
      agentRunId: 'scout-1',
      sourceRunId: null,
    })
  })
})

describe('6. the publish rule decides', () => {
  it('publishes a new routine item when every condition holds', async () => {
    expect(await h.submit(POST)).toEqual({ status: 'created', id: '1', published: true })
    expect(await h.storedPost('1')).toEqual({
      decision: describeDecision({ publish: true, reasons: [] }),
      live: 'published',
    })
  })

  it('reads the scopes from the caller the server checked, never from the request', async () => {
    const request = { ...POST, scopes: ['publish'] } as SuggestionRequest
    const caller = { ...SCOUT, scopes: ['read', 'suggest'] as const }
    expect(await h.submit(request, caller)).toEqual({
      status: 'created',
      id: '1',
      published: false,
    })
    expect((await h.storedPost('1'))?.decision).toContain(HOLD.scope)
  })

  it('reads the switch and its categories from the settings at every call', async () => {
    h.settings.read.mockResolvedValueOnce({ switchOn: false, categories: ON.categories })
    expect(await h.submit(POST)).toMatchObject({ published: false })
    h.settings.read.mockResolvedValueOnce({ switchOn: true, categories: ['library'] })
    const other = { ...POST, externalId: 'x:2', contentHash: '2'.repeat(64) }
    expect(await h.submit(other)).toMatchObject({ published: false })
    expect((await h.storedPost('1'))?.decision).toContain(HOLD.switchOff)
    expect((await h.storedPost('2'))?.decision).toContain(HOLD.category)
    expect(h.settings.read).toHaveBeenCalledTimes(2)
  })

  it('holds an item whose judgment is not routine, with the same answer', async () => {
    expect(await h.submit({ ...POST, judgment: { verdict: 'routine' } })).toEqual({
      status: 'created',
      id: '1',
      published: false,
    })
  })
})
