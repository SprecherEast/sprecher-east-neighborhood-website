import type { ItemId } from '@/platform/lib'

/**
 * A post's author as News names one: the account's id and the name it shows, which may be empty.
 * Accounts keep everything else private (#1880).
 */
export type AuthorName = { id: ItemId; name: string | null }

/**
 * The authors of a post in the order its editors set them (`ids`), from `found`, the accounts
 * read in any order: an id with no account found is left out, and each author carries its id and
 * name and nothing else, whatever the read gave.
 */
export function inEditorsOrder(ids: readonly ItemId[], found: readonly AuthorName[]): AuthorName[] {
  const byId = new Map(found.map(({ id, name }) => [id, name]))
  return ids.flatMap((id) => (byId.has(id) ? [{ id, name: byId.get(id) ?? null }] : []))
}

/**
 * A post's byline: "Ana", "Ana and Ben", "Ana, Ben and Cy" (no serial comma), or an empty
 * string when there are no names.
 */
export function formatAuthors(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? ''

  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}
