/*
 * The data links Accounts declares (decision 0026 rule D2, §3.2, #1880): the relation fields of
 * other owners' content types that may point at accounts, one row each: the content type holding
 * the field (`from`), its path as the data model names it (`field`) and Accounts's type (`to`).
 * What such a link stands for is Accounts's `AccountReference` (`domain/accountReference.ts`,
 * exported from `index.ts`): an account's id and name, and nothing else of a private account. The
 * map scan reads the list as written text, so it stays plain string literals.
 */
export const DATA_LINKS = [
  // A post's authors, whose names News shows through the account reference (`payload.config.ts`)
  { from: 'posts', field: 'authors', to: 'users' },
] as const
