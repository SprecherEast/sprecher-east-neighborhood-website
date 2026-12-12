import type { ContentKind } from '@/platform/lib'

// What this area announces through the Content changed port (decision 0026 §3.2, #1765)

/** A question on the FAQ page, as its saves and deletes are announced. */
export const FAQ_CONTENT: ContentKind = { area: 'directory', type: 'faq' }

/** A local resource, as its saves and deletes are announced. */
export const RESOURCE_CONTENT: ContentKind = { area: 'directory', type: 'resource' }
