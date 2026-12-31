import { describeAgentAccountsContract } from './contract/agentAccounts'
import { testAccountId } from './ids'
import { inMemoryAgentAccounts } from './inMemoryAgentAccounts'

/* The fake against the contract Accounts' reader on Payload passes too (#1928). */

describeAgentAccountsContract('the in-memory fake', async () => {
  const [agent, unnamedAgent, editor, admin, gone] = [1, 2, 3, 4, 5].map(testAccountId)
  // More than the port names, as a stored account holds: the fake must not pass it on
  const stored = { email: 'someone@example.com', role: 'agent' }
  return {
    accounts: inMemoryAgentAccounts([
      { ...stored, id: agent, name: 'scout', isAgent: true },
      { ...stored, id: unnamedAgent, name: null, isAgent: true },
      { ...stored, id: editor, name: 'ben', isAgent: false },
      { ...stored, id: admin, name: 'ana', isAgent: false },
    ]),
    agent,
    unnamedAgent,
    editor,
    admin,
    gone,
  }
})
