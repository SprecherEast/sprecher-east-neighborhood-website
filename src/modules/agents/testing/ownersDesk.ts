import type { PayloadRequest } from 'payload'
import { vi } from 'vitest'

import type {
  EventDraft,
  ItemId,
  ReviewedItem,
  ReviewState,
  RichTextValue,
  SaveAnswer,
} from '@/platform/lib'
import { p, root } from '@/platform/lib/lexicalNodes'

import { ON_REQUEST_PREFIX } from '../domain/publishOnRequest'
import { REVISION_PREFIX } from '../domain/revision'
import type { DeskReach, SuggestionStores } from '../cms/tools/suggestionStores'

/*
 * Stubbed review desks for the unit tests of the tools on the owner's word (#1873): what each tool
 * asks of the suggestion contract, and the items it reads, in the states the review rules allow or
 * refuse. The whole call through the real MCP handler and the Payload store is in the
 * `*.payload.test.ts` files beside the tools.
 */

export const TITLE = 'Door Creek skating'

/** A text of plain paragraphs, as the contract carries it. */
export const textOf = (...lines: string[]) => root(lines.map(p)) as unknown as RichTextValue

/** A draft with every field set, so a test sees what a tool changes. */
export const draftOf = (extra: Partial<EventDraft> = {}): EventDraft => ({
  title: TITLE,
  summary: 'Skating at Door Creek.',
  previewTitle: null,
  previewSummary: null,
  body: textOf('Skate rental is five dollars.'),
  coverId: '11',
  previewImageId: '11',
  categoryIds: ['3'],
  day: '2026-12-20T00:00:00.000Z',
  timeStart: '6:00 PM',
  timeEnd: '8:00 PM',
  registrationUrl: 'https://example.com/old-link',
  ...extra,
})

const state = (extra: Partial<ReviewState>): ReviewState => ({
  liveStatus: 'draft',
  latestStatus: 'draft',
  moderationStatus: 'suggested',
  title: TITLE,
  liveTitle: TITLE,
  publishDecision: 'Held for review.',
  previousDecision: null,
  previousVersionKnown: true,
  latestVersion: 'v2',
  ...extra,
})

const item = (
  reviewState: ReviewState,
  draft: Partial<EventDraft> = {},
  livePictures: ReviewedItem<EventDraft>['livePictures'] = { coverId: null, previewImageId: null },
): ReviewedItem<EventDraft> => ({
  state: reviewState,
  slug: 'door-creek-skating',
  draft: draftOf(draft),
  livePictures,
  provenance: {
    sourceName: 'City of Madison',
    sourceUrl: 'https://example.com/source',
    externalId: 'city:1',
    agentRunId: 'run-1',
  },
})

/** A suggestion waiting in the review queue, nothing of it live. */
export const heldItem = (draft: Partial<EventDraft> = {}) => item(state({}), draft)

/** A live item with nothing pending on it. */
export const liveItem = (draft: Partial<EventDraft> = {}) =>
  item(
    state({ liveStatus: 'published', latestStatus: 'published', moderationStatus: null }),
    draft,
    { coverId: '11', previewImageId: '12' },
  )

/** A live item with a revision these tools drafted pending, named by the revision's title. */
export const revisedItem = (title = `${TITLE} (revised)`, draft: Partial<EventDraft> = {}) =>
  item(
    state({
      liveStatus: 'published',
      latestStatus: 'draft',
      moderationStatus: null,
      title,
      publishDecision: `Staff wrote it.\n${REVISION_PREFIX} (agent account 2, 2026-12-13T10:00:00.000Z): title.`,
      previousDecision: 'Staff wrote it.',
    }),
    { title, ...draft },
    { coverId: '11', previewImageId: '12' },
  )

/** A live item these tools published, unsaved since. */
export const publishedOnRequest = () =>
  item(
    state({
      liveStatus: 'published',
      latestStatus: 'published',
      moderationStatus: 'approved',
      publishDecision: `Held for review.\n${ON_REQUEST_PREFIX} (agent account 2, 2026-12-13T10:00:00.000Z).`,
      previousDecision: 'Held for review.',
    }),
  )

const SAVED: SaveAnswer = { status: 'saved', slug: 'door-creek-skating', refreshed: true }

/** A desk that reads `found` and saves everything, recording every call. */
export function deskOf(found: ReviewedItem<EventDraft> | null) {
  return {
    read: vi.fn(async (_id: ItemId) => found),
    publish: vi.fn(async (..._args: unknown[]): Promise<SaveAnswer> => SAVED),
    takeBack: vi.fn(async (..._args: unknown[]): Promise<SaveAnswer> => SAVED),
    saveDraft: vi.fn(async (..._args: unknown[]): Promise<SaveAnswer> => SAVED),
  }
}
export type StubDesk = ReturnType<typeof deskOf>

/** The same desk for both collections: the tools pick it by the collection named. */
export const reachOf = (desk: StubDesk) =>
  ({ posts: () => desk, events: () => desk }) as unknown as DeskReach<
    'read' | 'publish' | 'takeBack' | 'saveDraft'
  >

/** A whole contract per collection, so a test can see which parts a tool is given. */
export const storesOf = (posts: StubDesk, events: StubDesk) =>
  ({
    posts: () => ({ intake: { readBody: vi.fn(), store: vi.fn() }, desk: posts }),
    events: () => ({ intake: { readBody: vi.fn(), store: vi.fn() }, desk: events }),
  }) as unknown as SuggestionStores

/** A request from agent account 2, with a log. */
export const requestOf = () =>
  ({
    user: { id: 2 },
    payload: { logger: { info: vi.fn(), warn: vi.fn() } },
  }) as unknown as PayloadRequest
