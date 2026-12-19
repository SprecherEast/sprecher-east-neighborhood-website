/*
 * The data links Events declares (decision 0026 rule D2, #1879): each relation field of another
 * owner's content type that points at a type Events owns. Each row names the content type that
 * holds the field (`from`, its slug), the field's path as the data model names it (`field`) and
 * the Events type it points at (`to`). The scan reads this list from the file's text
 * (`scripts/knowledge-map/dataLinks.mjs`), so it stays plain string literals, and a row whose
 * `to` Events does not own allows nothing; a test checks each row names a real relation field to
 * its type. The rows are Payload's vocabulary, so they sit in `cms/`, not in `domain/`.
 */
export const DATA_LINKS = [
  // The search index copies each event (the search plugin's setup in `src/payload.config.ts`)
  { from: 'search', field: 'doc', to: 'events' },
  // A redirect can send an old address to an event (#1951)
  { from: 'redirects', field: 'to.reference', to: 'events' },
] as const
