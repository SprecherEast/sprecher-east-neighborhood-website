import type { ContentKind } from '@/platform/lib'

// What this area announces through the Content changed port (decision 0026 §3.2, #1765)

/** A CMS page, as its saves and deletes are announced. */
export const PAGE_CONTENT: ContentKind = { area: 'site', type: 'page' }
