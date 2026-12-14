import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { BodyReading, ItemId, RichTextValue, StoreAnswer, SuggestedItem } from '@/platform/lib'

import { SITE_TIMEZONE } from '@/platform/lib/timezone'

import { toEventSchedule } from '../../domain/suggestion'
import type * as filing from './createSuggestion'
import { createSuggestion } from './createSuggestion'
import type * as runs from './runs'
import { submitSuggestionShape, type SubmitSuggestionInput } from './schemas'
import { submitSuggestion, submitSuggestionTool } from './submitSuggestion'
import { intakesOf, type SuggestionIntakes, type SuggestionStores } from './suggestionStores'

/*
 * What `submitSuggestion` sends to an area's intake and answers the agent (#1872): the suggestion
 * in the contract's words, built from the input, the categories and the body as the intake reads
 * it; the same answers as before, with ids as numbers; and the same refusals. Filing it, with the
 * publish rule and the failed-publish fallback, is `createSuggestion.test.ts`; storing it, the
 * areas' own `cms/suggestions.payload.test.ts`; the whole call through the real MCP handler,
 * `publishRule.payload.test.ts` and the `src/payload.config.*Suggestion*.test.ts` files.
 */

vi.mock('./runs', async (importOriginal) => ({
  ...(await importOriginal<typeof runs>()),
  findOwnRun: vi.fn(async () => ({ id: 1 })),
}))
vi.mock('./createSuggestion', async (importOriginal) => ({
  ...(await importOriginal<typeof filing>()),
  createSuggestion: vi.fn(),
}))

const BODY = { root: { type: 'root', children: [] } } as unknown as RichTextValue

/** Categories as the `categories` find gives them: `news` (no picture) under `city` (picture 20). */
type CategoryDoc = { id: number; slug: string; parent: number | null; defaultImage: number | null }
const CATEGORIES: CategoryDoc[] = [
  { id: 3, slug: 'news', parent: 4, defaultImage: null },
  { id: 4, slug: 'city', parent: null, defaultImage: 20 },
]

const find = vi.fn(async ({ where }: { where: Record<string, { in: unknown[] }> }) => {
  const [field, { in: wanted }] = Object.entries(where)[0] as [string, { in: unknown[] }]
  const docs = CATEGORIES.filter((doc) => wanted.includes(doc[field as 'id' | 'slug']))
  return { docs }
})
const req = { payload: { find }, user: { id: 1 } } as unknown as PayloadRequest

function intakeFor() {
  return {
    readBody: vi.fn(async (): Promise<BodyReading> => ({ ok: true, body: BODY })),
    findStored: vi.fn(async (): Promise<ItemId | null> => null),
    store: vi.fn(async (): Promise<StoreAnswer> => ({ status: 'refused' })),
    hold: vi.fn(async () => {}),
  }
}

let posts: ReturnType<typeof intakeFor>
let events: ReturnType<typeof intakeFor>
let intakes: SuggestionIntakes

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
} as unknown as SubmitSuggestionInput

const EVENT = {
  ...POST,
  collection: 'events',
  title: 'Tree lighting',
  startsAt: '2026-12-05T23:00:00.000Z',
  endsAt: '2026-12-06T01:00:00.000Z',
  venue: 'Reindahl Park',
  address: null,
} as unknown as SubmitSuggestionInput

beforeEach(() => {
  vi.clearAllMocks()
  posts = intakeFor()
  events = intakeFor()
  intakes = { posts: () => posts, events: () => events }
  vi.mocked(createSuggestion).mockResolvedValue({ status: 'created', id: '7', published: false })
})

/** The suggestion `createSuggestion` was given. */
const filed = () => vi.mocked(createSuggestion).mock.calls[0]?.[3] as SuggestedItem

describe('the suggestion in the contract’s words', () => {
  it('builds a post from the input, its categories and the body the intake read', async () => {
    expect(await submitSuggestion(req, POST, intakes)).toEqual({
      status: 'created',
      id: 7,
      published: false,
    })
    expect(posts.readBody).toHaveBeenCalledExactlyOnceWith(POST.bodyMarkdown)
    expect(filed()).toEqual({
      title: POST.title,
      slug: 'holiday-trash-pickup-moves-a-day-abcdef12',
      summary: POST.summary,
      body: BODY,
      categoryIds: ['3'],
      // The first category has none, so its parent's
      imageId: '20',
      sourceName: POST.sourceName,
      sourceUrl: POST.sourceUrl,
      externalId: POST.externalId,
      contentHash: POST.contentHash,
      audience: ['families'],
    })
    expect(vi.mocked(createSuggestion).mock.calls[0]?.slice(0, 3)).toEqual([req, posts, POST])
    expect(events.store).not.toHaveBeenCalled()
  })

  it('builds an event with its day and times in the site timezone, through Events’s intake', async () => {
    await submitSuggestion(req, EVENT, intakes)
    const schedule = toEventSchedule(
      { startsAt: '2026-12-05T23:00:00.000Z', endsAt: '2026-12-06T01:00:00.000Z' },
      SITE_TIMEZONE,
    )
    expect(filed()).toMatchObject({
      title: 'Tree lighting',
      day: schedule.date,
      timeStart: schedule.timeStart,
      timeEnd: schedule.timeEnd,
      venue: 'Reindahl Park',
      address: null,
    })
    expect(vi.mocked(createSuggestion).mock.calls[0]?.[1]).toBe(events)
    expect(posts.readBody).not.toHaveBeenCalled()
  })

  it('gives an event with no venue or address an empty place', async () => {
    await submitSuggestion(req, { ...EVENT, venue: null, address: undefined }, intakes)
    expect(filed()).toMatchObject({ venue: '', address: null })
  })

  it('gives no picture when no chosen category or parent has one', async () => {
    find.mockResolvedValueOnce({
      docs: [{ id: 5, slug: 'news', parent: null, defaultImage: null }],
    })
    await submitSuggestion(req, POST, intakes)
    expect(filed()).toMatchObject({ categoryIds: ['5'], imageId: null })
  })
})

describe('the same answers as before', () => {
  it('answers duplicate with the stored id, by source id or fingerprint, before anything else', async () => {
    posts.findStored.mockResolvedValueOnce('5')
    expect(await submitSuggestion(req, POST, intakes)).toEqual({ status: 'duplicate', id: 5 })
    expect(posts.findStored).toHaveBeenCalledWith({
      externalId: POST.externalId,
      contentHash: POST.contentHash,
    })
    expect(find).not.toHaveBeenCalled()
    expect(createSuggestion).not.toHaveBeenCalled()
  })

  it('answers a publish with published true and a number id', async () => {
    vi.mocked(createSuggestion).mockResolvedValue({ status: 'created', id: '8', published: true })
    expect(await submitSuggestion(req, POST, intakes)).toEqual({
      status: 'created',
      id: 8,
      published: true,
    })
  })

  it('answers duplicate with the other call’s id when two calls race', async () => {
    vi.mocked(createSuggestion).mockResolvedValue({ status: 'duplicate' })
    posts.findStored.mockResolvedValueOnce(null).mockResolvedValueOnce('9')
    expect(await submitSuggestion(req, POST, intakes)).toEqual({ status: 'duplicate', id: 9 })
    expect(posts.findStored).toHaveBeenLastCalledWith({
      externalId: POST.externalId,
      contentHash: POST.contentHash,
    })
  })

  it('refuses, rather than answer an id, when the item it raced with is gone', async () => {
    vi.mocked(createSuggestion).mockResolvedValue({ status: 'duplicate' })
    await expect(submitSuggestion(req, POST, intakes)).rejects.toMatchObject({
      message: 'The suggestion could not be stored.',
      status: 400,
      isPublic: true,
    })
  })

  it('lets a failure of the filing through as it was', async () => {
    const failure = new Error('database down')
    vi.mocked(createSuggestion).mockRejectedValue(failure)
    await expect(submitSuggestion(req, POST, intakes)).rejects.toBe(failure)
  })
})

describe('the same refusals as before', () => {
  it('refuses an unknown category before reading the body', async () => {
    await expect(submitSuggestion(req, { ...POST, categories: ['nope'] }, intakes)).rejects.toThrow(
      'Unknown category: nope.',
    )
    expect(posts.readBody).not.toHaveBeenCalled()
  })

  it('refuses a body with a malformed tag, with the reasons', async () => {
    posts.readBody.mockResolvedValueOnce({
      ok: false,
      problems: {
        refused: [
          { tag: 'Chart', reason: 'A chart needs data.' },
          { tag: 'FactTabs', reason: 'Fact tabs need a tab.' },
        ],
        unread: [{ tag: 'Chart', count: 1 }],
      },
    })
    await expect(submitSuggestion(req, POST, intakes)).rejects.toMatchObject({
      message: 'A chart needs data. Fact tabs need a tab.',
      status: 400,
    })
    expect(createSuggestion).not.toHaveBeenCalled()
  })

  it('refuses a body with tags it could not read, naming them', async () => {
    posts.readBody.mockResolvedValueOnce({
      ok: false,
      problems: {
        refused: [],
        unread: [
          { tag: 'Chart', count: 2 },
          { tag: 'SectionTabs', count: 1 },
        ],
      },
    })
    await expect(submitSuggestion(req, POST, intakes)).rejects.toMatchObject({
      message:
        '2 <Chart> tag(s) and 1 <SectionTabs> tag(s) could not be read, so nothing was stored. Check that every tag ends with /> (a <SectionTabs> ends with </SectionTabs>) and that a quote, brace or bracket inside text is written as \\u0022, \\u007b, \\u007d, \\u005b or \\u005d.',
      status: 400,
    })
  })

  it('refuses an event with no start', async () => {
    await expect(
      submitSuggestion(req, { ...EVENT, startsAt: undefined }, intakes),
    ).rejects.toMatchObject({ message: 'An event needs startsAt.', status: 400 })
  })
})

describe('the tool an AI sees', () => {
  it('keeps its name, its description and its input', () => {
    const tool = submitSuggestionTool(intakes)
    expect(tool.name).toBe('submitSuggestion')
    expect(tool.description).toBe(
      'Suggest a new event or news post, with its card summary and one or two category slugs from ' +
        'the categories find, and the first category’s default image. It is stored as an ' +
        'unpublished draft for staff to review, unless the site’s publish rule lets this client ' +
        'publish it at once (a routine item from an official source, with your complete routine ' +
        'judgment); the server decides, and nothing in the item can change that. Answers ' +
        '{"status":"created","id","published"} or, when the same externalId or contentHash is ' +
        'already stored, {"status":"duplicate","id"}.',
    )
    expect(tool.parameters).toBe(submitSuggestionShape)
  })

  it('answers one line of JSON', async () => {
    const answer = await submitSuggestionTool(intakes).handler({ ...POST }, req)
    expect(answer).toEqual({
      content: [{ type: 'text', text: '{"status":"created","id":7,"published":false}' }],
    })
  })
})

describe('what the tool may reach', () => {
  it('is given only each area’s intake, never its review desk', () => {
    const desk = { publish: vi.fn(), takeBack: vi.fn(), save: vi.fn() }
    const stores = {
      posts: () => ({ intake: posts, desk }),
      events: () => ({ intake: events, desk }),
    } as unknown as SuggestionStores
    const reach = intakesOf(stores)
    expect(reach.posts(req)).toBe(posts)
    expect(reach.events(req)).toBe(events)
    expect(reach.posts(req)).not.toHaveProperty('desk')
  })
})
