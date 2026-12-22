import type { AuthorName } from '../domain/authors'
import type { AuthorNames } from '../domain/ports'

/**
 * The authors' names a test gives News (#1880): `accounts` are the accounts that exist, and
 * `namesOf` answers as the port says, in the accounts' own order rather than the one asked for,
 * leaving out an id with no account. `asked` records each call's ids.
 */
export function inMemoryAuthorNames(accounts: readonly AuthorName[]): AuthorNames & {
  asked: (readonly string[])[]
} {
  const asked: (readonly string[])[] = []
  return {
    asked,
    async namesOf(ids) {
      asked.push(ids)
      return accounts.filter(({ id }) => ids.includes(id))
    },
  }
}
