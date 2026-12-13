import type { PostChanges, PostDraft, SuggestedItem, Suggestions } from '@/platform/lib'

/*
 * The News suggestion port (decision 0026 §3.2, #1871): how AI agent access files a suggested post
 * and acts on one the owner names, in the contract's own words (`src/platform/lib/suggestions.ts`).
 * `cms/suggestions.ts` binds the Payload store to it; `testing/suggestionsContract.ts` holds every
 * store to it.
 */
export type PostSuggestions = Suggestions<SuggestedItem, PostDraft, PostChanges>
