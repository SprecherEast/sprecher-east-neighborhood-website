import type { ContentKind } from '@/platform/lib'

// What this area announces through the Content changed port (decision 0026 §3.2, #1765)

/** An event, as its saves and deletes are announced. */
export const EVENT_CONTENT: ContentKind = { area: 'events', type: 'event' }
