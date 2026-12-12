import { beforeAll, vi } from 'vitest'

import type { EventChanges, EventDraft, SuggestedEvent } from '@/platform/lib'
import { describeSuggestionsContract } from '@/platform/lib/testing/suggestionsContract'
import {
  bootSuggestionHarness,
  MARKDOWN,
  suggestedItem,
} from '@/platform/payload/testing/suggestionHarness'

import { eventSuggestions } from './suggestions'

// A published item refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/*
 * Events's binding of the suggestion store (#1871), held to the suggestion contract on real Payload
 * (in-memory SQLite) with an agent account as the caller, so access and `holdSuggestions` apply.
 */

let h: Awaited<ReturnType<typeof bootSuggestionHarness>>

beforeAll(async () => {
  h = await bootSuggestionHarness('events')
}, 60_000)

const event = (n: number): SuggestedEvent => ({
  ...suggestedItem(n, h.categoryIds),
  day: '2027-03-04T00:00:00.000Z',
  timeStart: '6:00 PM',
  timeEnd: null,
  venue: 'Pinney Library',
  address: null,
})

describeSuggestionsContract<SuggestedEvent, EventDraft, EventChanges>(
  'the Payload store, for events',
  {
    create: async () => {
      await h.empty()
      return eventSuggestions(await h.request())
    },
    suggestion: event,
    refusable: (n) => ({ ...event(n), title: '' }),
    retitle: (title) => ({ title }),
    markdown: MARKDOWN,
  },
)
