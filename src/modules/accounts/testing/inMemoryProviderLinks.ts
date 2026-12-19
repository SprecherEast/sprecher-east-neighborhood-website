import type { AccountId } from '../domain/ids'
import type { ProviderLinks } from '../domain/ports'
import type { SocialProvider } from '../domain/socialSignIn'

/*
 * An in-memory store of the accounts' provider links for the use-case tests (#1895, #1896), held
 * to the Accounts storage port's contract (`contract/providerLinks.ts`) like the Payload adapter:
 * a link belongs to one account, an identity is on at most one account, and linking or removing
 * one happens only while that account has none or has it, once, and an account the store never
 * gave (`holds` says no) is linked to nothing. Each call reads and writes with no `await` in
 * between, so two links or removals at the same moment hold here as on Payload's one conditional
 * write.
 */

/** Links for the accounts `holds` says the store holds. */
export function inMemoryProviderLinks(holds: (account: AccountId) => boolean): ProviderLinks {
  // Each link by its account and provider, with the account it belongs to and the identity
  const links = new Map<string, { account: AccountId; provider: SocialProvider; subject: string }>()
  const key = (account: AccountId, provider: SocialProvider) => `${provider}:${account}`
  const holder = (provider: SocialProvider, subject: string) =>
    [...links.values()].find((link) => link.provider === provider && link.subject === subject)

  return {
    isLinked: async (account, provider) => links.has(key(account, provider)),

    accountLinkedTo: async (provider, subject) => holder(provider, subject)?.account ?? null,

    async link(account, provider, subject) {
      if (!holds(account) || links.has(key(account, provider)) || holder(provider, subject)) {
        return false
      }
      links.set(key(account, provider), { account, provider, subject })
      return true
    },

    unlink: async (account, provider) => links.delete(key(account, provider)),
  }
}
