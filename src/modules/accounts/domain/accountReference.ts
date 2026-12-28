import type { AccountId } from './ids'

/*
 * Accounts's contract for the areas that name an account (decision 0026 §1.5 and §3.2, rule D2,
 * #1880, #1928): the account reference. Accounts are private, so another area gets an account's id,
 * the name it shows and whether it is an AI agent's, and nothing else of it. News names a post's
 * authors this way, by id and name alone; the composition root joins the two, so neither imports
 * the other.
 */

/**
 * An account as another area may know it: its id, its name, which may be empty, and whether it is
 * an AI agent's. Never its email address or its role.
 */
export type AccountReference = { id: AccountId; name: string | null; isAgent: boolean }

/** The part of the reference that names an account: what a post shows of its authors, publicly. */
export type AccountName = Pick<AccountReference, 'id' | 'name'>

/**
 * The names of accounts, for the areas that show who wrote or did something: `namesOf` gives, for
 * each id that names an account, its id and name, in no particular order, and leaves out an id with
 * no account (one deleted, or an id the store never gave) and one whose read failed, so one
 * failure costs only that name. A caller passes ids only, and gets nothing but the id and the
 * name, whoever is signed in.
 */
export type AccountNames = {
  namesOf(ids: readonly AccountId[]): Promise<AccountName[]>
}

/**
 * The accounts AI agents act as, for the area that gives agents their access (#1928): `find`
 * gives the reference of the account `id` names, an agent's or not (`isAgent` says which), whoever
 * is signed in. It is null for an account that is gone, an id the store never gave, or a read that
 * failed, so a caller asking whether an account is still an agent's gets a no in each.
 */
export type AgentAccounts = {
  find(id: AccountId): Promise<AccountReference | null>
}
