import type { ItemId } from '@/platform/lib'

import type { AgentAccounts } from './ports'

/**
 * What this area reads of an account: the name it shows and whether it is an AI agent's, or null
 * for one that is gone or could not be read. Accounts supplies the reader (its account reference)
 * and the app hands it in, so neither area imports the other (decision 0026 §3.1 item 22, #1929).
 */
export type AccountReader = {
  find(id: ItemId): Promise<{ name: string | null; isAgent: boolean } | null>
}

/**
 * The accounts a client acts as (`AgentAccounts`), answered from that reader. Only a plain yes makes
 * an account an agent's: one that is gone, has another role or could not be read is none.
 */
export const agentAccountsOf = (accounts: AccountReader): AgentAccounts => ({
  isAgent: async (id) => (await accounts.find(id))?.isAgent === true,
  displayName: async (id) => (await accounts.find(id))?.name ?? null,
})
