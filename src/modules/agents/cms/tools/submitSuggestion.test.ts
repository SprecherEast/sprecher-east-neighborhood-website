import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import type { StoreAnswer } from '@/platform/lib'

import type { SubmitRefusal, Submitted, SuggestionFlows } from '../../domain/ports'
import pinned from '../../testing/submitSuggestionTools.json'
import type { SuggestionFlowsFor } from '../flows'
import { callerOfRequest } from '../scopes'
import type * as scopes from '../scopes'
import { categoryImage, submitSuggestionTool } from './submitSuggestion'
import { intakesOf, type SuggestionStores } from './suggestionStores'

/*
 * `submitSuggestion` as a thin edge (#1933): it parses the arguments, hands the suggest flow the
 * caller the server checked and the input, and words the flow's answer exactly as before:
 * the same line of JSON with ids as numbers, and every refusal with the same status and words. The
 * flow itself is `application/suggestions/submitSuggestion.test.ts` on the fakes; the whole call
 * through the real MCP handler, `publishRule.payload.test.ts`, `publishRuleInjection.payload.test.ts`,
 * `cms/sourceRun.payload.test.ts` and the `src/payload.config.*Suggestion*.test.ts` files. Also
 * here: the tool an AI sees keeps its name, description and input, pinned from `main` before the
 * move (`testing/submitSuggestionTools.json`); since then, the tool's and the judgment's
 * descriptions changed when filing stopped publishing (#2040), and a post's `activeUntil` was
 * added (#1817).
 */

vi.mock('../scopes', async (importOriginal) => ({
  ...(await importOriginal<typeof scopes>()),
  callerOfRequest: vi.fn(),
}))

// The Payload store keeps a refusal's original error beside its answer; here the test does
const causes = new WeakMap<object, unknown>()
vi.mock('@/platform/payload/suggestionStore', () => ({
  refusalCause: (answer: object) => causes.get(answer),
}))

const refusedBy = (cause?: unknown): StoreAnswer => {
  const answer: StoreAnswer = { status: 'refused' }
  if (cause !== undefined) causes.set(answer, cause)
  return answer
}

const CALLER = { id: '10', scopes: ['suggest' as const], credential: 'oauth' as const }
const req = { t: (key: string) => key } as unknown as PayloadRequest

const POST = {
  collection: 'posts',
  title: 'Holiday trash pickup moves a day',
  bodyMarkdown: 'Pickup moves one day later.',
  summary: 'Trash pickup moves one day later this week.',
  categories: ['news'],
  sourceName: 'City of Madison',
  sourceUrl: 'https://www.cityofmadison.com/news/1',
  externalId: 'city-news:1',
  contentHash: 'abcdef12'.repeat(8),
  audience: ['families'],
  runId: 'run-1',
}

let flows: { submitSuggestion: ReturnType<typeof vi.fn<SuggestionFlows['submitSuggestion']>> }
const reach: SuggestionFlowsFor = () => flows
const call = (args: Record<string, unknown> = POST) =>
  submitSuggestionTool(reach).handler(args, req)
const answers = (filed: Submitted | SubmitRefusal) =>
  flows.submitSuggestion.mockResolvedValueOnce(filed)

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(callerOfRequest).mockReturnValue(CALLER)
  flows = {
    submitSuggestion: vi.fn(
      async () => ({ status: 'created', id: '7', published: false }) as const,
    ),
  }
})

describe('the flow it calls', () => {
  it('hands the flow the caller the server checked and the parsed input', async () => {
    await call({ ...POST, sourceRunId: null })
    expect(callerOfRequest).toHaveBeenCalledWith(req)
    expect(flows.submitSuggestion).toHaveBeenCalledExactlyOnceWith(CALLER, {
      ...POST,
      sourceRunId: null,
    })
  })

  it('accepts a judgment and hands it on unread: filing never publishes (#2040)', async () => {
    const judgment = { verdict: 'routine', anything: ['else'] }
    await call({ ...POST, judgment })
    expect(flows.submitSuggestion).toHaveBeenCalledExactlyOnceWith(CALLER, { ...POST, judgment })
  })

  it('refuses malformed arguments before the flow runs', async () => {
    await expect(call({ ...POST, extra: true })).rejects.toThrow()
    await expect(call({ ...POST, collection: 'events' })).rejects.toThrow('An event needs startsAt')
    await expect(call({ ...POST, categories: ['news', 'news'] })).rejects.toThrow()
    expect(flows.submitSuggestion).not.toHaveBeenCalled()
  })

  it('hands on the day a post stays current until, and refuses it elsewhere (#1817)', async () => {
    await call({ ...POST, activeUntil: '2026-12-08' })
    expect(flows.submitSuggestion).toHaveBeenCalledExactlyOnceWith(CALLER, {
      ...POST,
      activeUntil: '2026-12-08',
    })
    const event = { ...POST, collection: 'events', startsAt: '2026-12-05T23:00:00Z' }
    await expect(call({ ...event, activeUntil: '2026-12-08' })).rejects.toThrow(
      'Only a post has activeUntil',
    )
    await expect(call({ ...POST, activeUntil: '2026-12-08T12:00:00Z' })).rejects.toThrow()
    expect(flows.submitSuggestion).toHaveBeenCalledTimes(1)
  })

  it('refuses a day that doesn’t exist, which would roll into the next month (#1817)', async () => {
    for (const day of ['2026-02-31', '2026-02-29', '2026-04-31', '2026-13-01', '2026-00-10']) {
      await expect(call({ ...POST, activeUntil: day })).rejects.toThrow()
    }
    // A leap day is a real day
    await call({ ...POST, activeUntil: '2028-02-29' })
    expect(flows.submitSuggestion).toHaveBeenCalledExactlyOnceWith(CALLER, {
      ...POST,
      activeUntil: '2028-02-29',
    })
  })

  it('lets a failure of the flow through as it was', async () => {
    const failure = new Error('database down')
    flows.submitSuggestion.mockRejectedValueOnce(failure)
    await expect(call()).rejects.toBe(failure)
  })
})

describe('the same answers as before, one line of JSON with ids as numbers', () => {
  it.each([
    [
      'a held draft',
      { status: 'created', id: '7', published: false },
      '{"status":"created","id":7,"published":false}',
    ],
    [
      'a publish',
      { status: 'created', id: '8', published: true },
      '{"status":"created","id":8,"published":true}',
    ],
    ['a duplicate', { status: 'duplicate', id: '5' }, '{"status":"duplicate","id":5}'],
  ] as const)('answers %s', async (_, filed, text) => {
    answers(filed)
    expect(await call()).toEqual({ content: [{ type: 'text', text }] })
  })

  it('refuses an id the store never gives, rather than answer it', async () => {
    answers({ status: 'created', id: 'not-a-number', published: false })
    await expect(call()).rejects.toThrow('The store answered an id it never gives.')
  })
})

describe('the same refusals as before', () => {
  it('answers not found for a run that is not the caller’s', async () => {
    answers({ refused: 'not-found' })
    await expect(call()).rejects.toMatchObject({ name: 'NotFound', status: 404 })
  })

  it('refuses unknown categories by name', async () => {
    answers({ refused: 'unknown-category', slugs: ['nope', 'gone'] })
    await expect(call()).rejects.toMatchObject({
      name: 'APIError',
      message: 'Unknown category: nope, gone.',
      status: 400,
      isPublic: true,
    })
  })

  it('refuses a body with a malformed tag, with the reasons', async () => {
    answers({
      refused: 'body',
      problems: {
        refused: [
          { tag: 'Chart', reason: 'A chart needs data.' },
          { tag: 'FactTabs', reason: 'Fact tabs need a tab.' },
        ],
        unread: [{ tag: 'Chart', count: 1 }],
      },
    })
    await expect(call()).rejects.toMatchObject({
      message: 'A chart needs data. Fact tabs need a tab.',
      status: 400,
      isPublic: true,
    })
  })

  it('refuses a body with tags it could not read, naming them', async () => {
    answers({
      refused: 'body',
      problems: {
        refused: [],
        unread: [
          { tag: 'Chart', count: 2 },
          { tag: 'SectionTabs', count: 1 },
        ],
      },
    })
    await expect(call()).rejects.toMatchObject({
      message:
        '2 <Chart> tag(s) and 1 <SectionTabs> tag(s) could not be read, so nothing was stored. Check that every tag ends with /> (a <SectionTabs> ends with </SectionTabs>) and that a quote, brace or bracket inside text is written as \\u0022, \\u007b, \\u007d, \\u005b or \\u005d.',
      status: 400,
      isPublic: true,
    })
  })

  it('refuses an event with no start', async () => {
    answers({ refused: 'no-start' })
    await expect(call()).rejects.toMatchObject({
      message: 'An event needs startsAt.',
      status: 400,
      isPublic: true,
    })
  })

  it('rethrows the store’s own refusal as the store raised it', async () => {
    const refusal = new Error('The following field is invalid: title')
    answers({ refused: 'store', answer: refusedBy(refusal) })
    await expect(call()).rejects.toBe(refusal)
  })

  it.each([
    ['the store gives no cause', { refused: 'store', answer: refusedBy() }],
    ['the item it raced with is gone', { refused: 'not-stored' }],
  ] as const)(
    'refuses with a public 400 that says only nothing was stored when %s',
    async (_, refusal) => {
      answers(refusal)
      await expect(call()).rejects.toMatchObject({
        name: 'APIError',
        message: 'The suggestion could not be stored.',
        status: 400,
        isPublic: true,
      })
    },
  )
})

describe('the tool an AI sees', () => {
  it('keeps its name, description and input, byte for byte', () => {
    const { name, description, parameters } = submitSuggestionTool(reach)
    const seen = [{ name, description, input: z.toJSONSchema(z.object(parameters)) }]
    expect(JSON.stringify(seen)).toBe(JSON.stringify(pinned))
  })
})

describe('what the flow may reach', () => {
  it('is given only each area’s intake, never its review desk', () => {
    const posts = { readBody: vi.fn() }
    const events = { readBody: vi.fn() }
    const desk = { publish: vi.fn(), takeBack: vi.fn(), save: vi.fn() }
    const stores = {
      posts: () => ({ intake: posts, desk }),
      events: () => ({ intake: events, desk }),
    } as unknown as SuggestionStores
    const reached = intakesOf(stores)
    expect(reached.posts(req)).toBe(posts)
    expect(reached.events(req)).toBe(events)
    expect(reached.posts(req)).not.toHaveProperty('desk')
  })
})

describe('categoryImage, for setPictures', () => {
  /** `news` (no picture) under `city` (picture 20), as the categories' store reads them. */
  const DOCS = [
    { id: 3, parent: 4, defaultImage: null },
    { id: 4, parent: null, defaultImage: 20 },
  ]
  const find = vi.fn(async ({ where }: { where: { id: { in: number[] } } }) => ({
    docs: DOCS.filter(({ id }) => where.id.in.includes(id)),
  }))
  const withCategories = { payload: { find } } as unknown as PayloadRequest

  it('gives the first category’s picture, or its parent’s, by stored id', async () => {
    expect(await categoryImage(withCategories, [3])).toBe(20)
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ collection: 'categories' }))
  })

  it('gives none for no categories, without a read', async () => {
    find.mockClear()
    expect(await categoryImage(withCategories, [])).toBeNull()
    expect(find).not.toHaveBeenCalled()
  })
})
