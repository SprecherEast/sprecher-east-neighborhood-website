import { describe, expect, it, vi } from 'vitest'

import { type AccountReader, agentAccountsOf } from './agentAccounts'

/**
 * What the sign-in and the publisher ask about an account, answered from the reader Accounts
 * supplies (#1929). Anything but a plain yes is a no: an account that is gone, one that is no longer
 * an agent's, and a read that failed never pass for an agent.
 */

const reading = (found: Awaited<ReturnType<AccountReader['find']>>) =>
  agentAccountsOf({ find: async () => found })

describe('agentAccountsOf', () => {
  it('says an account is an agent only when the reader says so', async () => {
    expect(await reading({ name: 'scout', isAgent: true }).isAgent('7')).toBe(true)
    expect(await reading({ name: 'ed', isAgent: false }).isAgent('7')).toBe(false)
  })

  it('takes an account that is gone, or could not be read, for no agent and gives no name', async () => {
    expect(await reading(null).isAgent('7')).toBe(false)
    expect(await reading(null).displayName('7')).toBeNull()
  })

  it('takes a flag that is not exactly true for a no', async () => {
    const odd = { name: 'scout', isAgent: 'yes' } as unknown as { name: string; isAgent: boolean }
    expect(await reading(odd).isAgent('7')).toBe(false)
  })

  it('gives the name, and null for an account with none', async () => {
    expect(await reading({ name: 'scout', isAgent: true }).displayName('7')).toBe('scout')
    expect(await reading({ name: null, isAgent: true }).displayName('7')).toBeNull()
  })

  it('asks for exactly the account it was asked about', async () => {
    const find = vi.fn(async () => null)
    const accounts = agentAccountsOf({ find })
    await accounts.isAgent('7')
    await accounts.displayName('8')
    expect(find.mock.calls).toEqual([['7'], ['8']])
  })

  it('answers no yes when the reader itself throws', async () => {
    const accounts = agentAccountsOf({ find: () => Promise.reject(new Error('down')) })
    await expect(accounts.isAgent('7')).rejects.toThrow('down')
  })
})
