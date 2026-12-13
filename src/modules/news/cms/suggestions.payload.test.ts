import { beforeAll, vi } from 'vitest'

import type { PostChanges, PostDraft, SuggestedItem } from '@/platform/lib'
import {
  bootSuggestionHarness,
  MARKDOWN,
  suggestedItem,
} from '@/platform/payload/testing/suggestionHarness'
import { describeSuggestionsContract } from '@/platform/lib/testing/suggestionsContract'

import { postSuggestions } from './suggestions'

// A published item refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/*
 * News's binding of the suggestion store (#1871), held to the suggestion contract on real Payload
 * (in-memory SQLite) with an agent account as the caller, so access and `holdSuggestions` apply.
 */

let h: Awaited<ReturnType<typeof bootSuggestionHarness>>

beforeAll(async () => {
  h = await bootSuggestionHarness('posts')
}, 60_000)

describeSuggestionsContract<SuggestedItem, PostDraft, PostChanges>('the Payload store, for posts', {
  create: async () => {
    await h.empty()
    return postSuggestions(await h.request())
  },
  suggestion: (n) => suggestedItem(n, h.categoryIds),
  refusable: (n) => ({ ...suggestedItem(n, h.categoryIds), title: '' }),
  retitle: (title) => ({ title }),
  markdown: MARKDOWN,
})
