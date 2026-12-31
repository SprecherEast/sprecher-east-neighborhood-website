import type { CollectionSlug, GlobalSlug } from 'payload'

/*
 * The data links the shared content base declares (decision 0026 rule D2, #1778): each relation
 * field of an area's content type that points at the base's categories. They name collection slugs
 * and stored field paths, Payload's vocabulary, so they sit here with the trait's storage
 * (`categoryStore.ts`), not in the kernel's port (decision 0026 §3.1 item 3).
 */

/** A relation field the base declares: the content type's slug, the field's path, the base's type. */
type DataLink = {
  from: CollectionSlug | GlobalSlug
  /**
   * The field's path in the scan's data model: `categories`, `layout{archive}.categories`,
   * `rows[].category`; a field inside unnamed tabs or rows is named as if at its parent's level.
   */
  field: string
  /** Only the content base's own types: a row can't declare a link to another owner's type */
  to: 'categories'
}

/**
 * The declared links. The scan reads this list from the file's text
 * (`scripts/knowledge-map/dataLinks.mjs`), so it stays plain string literals; a test checks it
 * reads exactly this list and that each row names a real relation field to its type. An area adds
 * its row when it moves onto the categorized trait (decision 0026 §3.2). A block one area defines
 * inside another area's content type is declared here too, from the content type that stores it:
 * the base owns the target, so it declares every link to it, whoever's code made the field.
 */
export const DATA_LINKS = [
  { from: 'events', field: 'categories', to: 'categories' },
  { from: 'posts', field: 'categories', to: 'categories' },
  // Events' "this week" block, stored in Site pages' layout (#1828)
  { from: 'pages', field: 'layout{eventsThisWeek}.rows[].category', to: 'categories' },
  // Site pages' archive block, whose posts News loads (#1912)
  { from: 'pages', field: 'layout{archive}.categories', to: 'categories' },
  // The publish rule's admin-only global: the categories AI agents may publish under (#1933)
  { from: 'publish-rule-settings', field: 'categories', to: 'categories' },
] as const satisfies readonly DataLink[]
