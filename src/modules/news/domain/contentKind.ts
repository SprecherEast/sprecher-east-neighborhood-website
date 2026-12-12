import type { ContentKind } from '@/platform/lib'

// What this area announces through the Content changed port (decision 0026 §3.2, #1765)

/** A post, as its saves and deletes are announced. */
export const POST_CONTENT: ContentKind = { area: 'news', type: 'post' }
