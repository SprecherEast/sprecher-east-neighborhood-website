import type { AccountId } from './ids'

/*
 * Accounts's contract for the areas that name an account (decision 0026 §1.5 and §3.2, rule D2,
 * #1880): the account reference. Accounts are private, so another area gets an account's id and
 * the name it shows, and nothing else of it. News names a post's authors this way; the
 * composition root joins the two, so neither imports the other.
 */

/** An account as another area may name it: its id and its name, which may be empty. */
export type AccountReference = { id: AccountId; name: string | null }

/**
 * The names of accounts, for the areas that show who wrote or did something: `namesOf` gives, for
 * each id that names an account, its reference, in no particular order, and leaves out an id with
 * no account (one deleted, or an id the store never gave) and one whose read failed, so one
 * failure costs only that name. A caller passes ids only, and gets nothing but the id and the
 * name, whoever is signed in.
 */
export type AccountNames = {
  namesOf(ids: readonly AccountId[]): Promise<AccountReference[]>
}
