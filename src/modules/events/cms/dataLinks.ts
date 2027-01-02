/*
 * The data links Events declares (decision 0026 rule D2, §3.2): the relation fields of other
 * owners' content types that may point at Events' types, one row each: the content type holding
 * the field (`from`), its path as the data model names it (`field`) and Events' type (`to`).
 * The map scan reads the list as written text, so it stays plain string literals.
 */
export const DATA_LINKS = [
  // The search index copies each event (the search plugin's setup in `src/payload.config.ts`)
  { from: 'search', field: 'doc', to: 'events' },
  // A redirect can send an old address to an event (#1951)
  { from: 'redirects', field: 'to.reference', to: 'events' },
  // A follow-up names the event that needs another look (#2284)
  { from: 'follow-ups', field: 'item', to: 'events' },
] as const
