import type { PayloadRequest } from 'payload'

import type {
  EventChanges,
  EventDraft,
  PostChanges,
  PostDraft,
  SuggestedEvent,
  SuggestedItem,
  Suggestions,
} from '@/platform/lib'

/**
 * The suggestion contract each area binds (decision 0026 §3.2, #1872), by the collection an agent
 * names: News's for `posts`, Events's for `events`. `payload.config.ts`, the composition root,
 * passes them to `createMcpOptions`, so this area files a suggestion without writing either
 * area's table itself (rule D3). Each is built per request, since the store acts for its caller.
 */
export type SuggestionStores = {
  posts: (req: PayloadRequest) => Suggestions<SuggestedItem, PostDraft, PostChanges>
  events: (req: PayloadRequest) => Suggestions<SuggestedEvent, EventDraft, EventChanges>
}
