import type { AccountReference, AgentAccounts } from '../domain/accountReference'

/**
 * Accounts' agent accounts reader for a test (#1928): `accounts` are the accounts that exist, and
 * `find` answers as the port says, a fresh object of the id, the name and the agent flag alone, so
 * a test account that holds more shows nothing more. Held to the reader's contract
 * (`contract/agentAccounts.ts`).
 */
export const inMemoryAgentAccounts = (accounts: readonly AccountReference[]): AgentAccounts => ({
  async find(wanted) {
    const found = accounts.find(({ id }) => id === wanted)
    return found ? { id: found.id, name: found.name, isAgent: found.isAgent } : null
  },
})
