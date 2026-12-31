import { beforeAll, describe, expect, it } from 'vitest'

import type { AgentAccounts } from '../../domain/accountReference'
import type { AccountId } from '../../domain/ids'
import { idsNamingNothing } from '../ids'

/*
 * The agent accounts reader's contract (#1928): one suite, run against the in-memory fake and the
 * Payload reader, so a test on the fake sees what the store would answer. No case names the reader
 * it runs on.
 */

/** A reader holding the four accounts the cases read, and the id of one that was deleted. */
export type SeededAgentAccounts = {
  accounts: AgentAccounts
  /** An agent's account, named "scout" */
  agent: AccountId
  /** An agent's account with no name */
  unnamedAgent: AccountId
  /** An editor's account, named "ben" */
  editor: AccountId
  /** An admin's account, named "ana" */
  admin: AccountId
  gone: AccountId
}

export function describeAgentAccountsContract(
  name: string,
  setup: () => Promise<SeededAgentAccounts>,
) {
  describe(`the agent accounts: ${name}`, () => {
    let seeded: SeededAgentAccounts

    beforeAll(async () => {
      seeded = await setup()
    }, 60_000)

    it('answers an agent’s account with its name and that it is an agent’s', async () => {
      const { accounts, agent } = seeded
      expect(await accounts.find(agent)).toEqual({ id: agent, name: 'scout', isAgent: true })
    })

    it('says a person’s account is not an agent’s, staff included', async () => {
      const { accounts, editor, admin } = seeded
      expect(await accounts.find(editor)).toEqual({ id: editor, name: 'ben', isAgent: false })
      expect(await accounts.find(admin)).toEqual({ id: admin, name: 'ana', isAgent: false })
    })

    it('answers an account with no name with an empty name', async () => {
      const { accounts, unnamedAgent } = seeded
      expect(await accounts.find(unnamedAgent)).toEqual({
        id: unnamedAgent,
        name: null,
        isAgent: true,
      })
    })

    it('answers the id, the name and the agent flag, and no other field', async () => {
      const { accounts, agent, unnamedAgent, editor, admin } = seeded
      for (const id of [agent, unnamedAgent, editor, admin]) {
        expect(Object.keys((await accounts.find(id)) ?? {}).sort()).toEqual([
          'id',
          'isAgent',
          'name',
        ])
      }
    })

    it('answers null for a deleted account and for an id no store gave', async () => {
      const { accounts, agent, gone } = seeded
      for (const id of [gone, '999999999', ...idsNamingNothing(agent)]) {
        expect(await accounts.find(id)).toBeNull()
      }
    })
  })
}
