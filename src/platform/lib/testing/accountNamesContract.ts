import { beforeAll, describe, expect, it } from 'vitest'

import type { ItemId } from '../itemId'

/*
 * The account names' contract (decision 0026 §3.2, #1880): one suite, run against every reader of
 * accounts' names, so News's fake of its `AuthorNames` port behaves as Accounts's account
 * reference, which the composition root binds to it. Kept in the kernel because no area imports
 * another's files. No case names the reader it runs on. Runners:
 * `src/modules/news/testing/inMemoryAuthorNames.test.ts` (the fake) and
 * `src/modules/accounts/data/accountNamesContract.payload.test.ts` (Accounts's read on Payload).
 */

/** An account as another area names it: its id and the name it shows, which may be empty. */
type NamedAccount = { id: ItemId; name: string | null }

/** What both areas' ports promise, in shape. */
type AccountNamesReader = { namesOf(ids: readonly ItemId[]): Promise<NamedAccount[]> }

/** A reader under test, holding the seed's accounts, and an account it held that is now deleted. */
export type SeededAccountNames = {
  names: AccountNamesReader
  /** The ids of the accounts the seed named, in that order */
  ids: ItemId[]
  /** The id of an account that was deleted */
  gone: ItemId
}

/** The accounts every case reads: two named and one with no name. */
const SEED = ['ana', 'ben', null] as const

/** Text no store gives as an id: it names nothing, and is never an error. */
const NAMING_NOTHING = ['', 'not-an-id', '0', '-1', '999999999']

/** Runs the contract against the reader `setup` makes, holding the accounts named in `seed`. */
export function describeAccountNamesContract(
  name: string,
  setup: (seed: readonly (string | null)[]) => Promise<SeededAccountNames>,
) {
  describe(`the account names: ${name}`, () => {
    let names: AccountNamesReader
    let ana: NamedAccount
    let ben: NamedAccount
    let unnamed: NamedAccount
    let gone: ItemId

    beforeAll(async () => {
      const seeded = await setup(SEED)
      names = seeded.names
      gone = seeded.gone
      ;[ana, ben, unnamed] = seeded.ids.map((id, index) => ({ id, name: SEED[index] ?? null }))
    }, 60_000)

    const byId = (accounts: readonly NamedAccount[]) =>
      [...accounts].sort((a, b) => a.id.localeCompare(b.id))
    /** The answer in a fixed order, since the port gives none. */
    const read = async (ids: ItemId[]) => byId(await names.namesOf(ids))

    it('gives each account’s id and name, in any order', async () => {
      expect(await read([ben.id, ana.id])).toEqual(byId([ana, ben]))
    })

    it('gives the id and name only', async () => {
      for (const account of await names.namesOf([ana.id, ben.id])) {
        expect(Object.keys(account).sort()).toEqual(['id', 'name'])
      }
    })

    it('gives an account with no name as one with an empty name', async () => {
      expect(await read([unnamed.id])).toEqual([unnamed])
    })

    it('leaves out a deleted account and an id no store gave', async () => {
      expect(await read([gone, ana.id, ...NAMING_NOTHING])).toEqual([ana])
    })

    it('names an account once, however often it is asked for', async () => {
      expect(await read([ana.id, ben.id, ana.id])).toEqual(byId([ana, ben]))
    })

    it('answers nothing for no ids, or none that name an account', async () => {
      expect(await names.namesOf([])).toEqual([])
      expect(await names.namesOf([gone, ...NAMING_NOTHING])).toEqual([])
    })
  })
}
