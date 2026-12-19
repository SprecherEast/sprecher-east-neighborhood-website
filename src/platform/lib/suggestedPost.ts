import type { SuggestedItem } from './suggestions'

/**
 * A suggested post (#1817): what every suggested item has, and the last day, `YYYY-MM-DD`, it is
 * current news, or none. News stores it as the post's "Current until" day; an event has none.
 */
export type SuggestedPost = SuggestedItem & { currentUntil?: string | null }
