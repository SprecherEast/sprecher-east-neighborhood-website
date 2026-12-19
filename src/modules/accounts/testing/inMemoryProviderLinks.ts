import type { AccountId } from '../domain/ids'
import type { ProviderLinks } from '../domain/ports'
import type { SocialProvider } from '../domain/socialSignIn'

/*
 * An in-memory store of the accounts' provider links for the use-case tests (#1895), held to the
 * Accounts storage port's contract (`contract/providerLinks.ts`) like the Payload adapter: a link
 * belongs to one account, an identity is on at most one account, and removing one happens only
 * while that account has it, once. Each call reads and writes with no `await` in between, so two
 * removals at the same moment hold here as on Payload's one conditional write.
 */

export type InMemoryProviderLinks = ProviderLinks & {
  /**
   * Links `subject` from `provider` to the account, as connecting it does, for a test to start
   * from; refuses an account that has one already or a subject another account holds.
   */
  link(account: AccountId, provider: SocialProvider, subject: string): void
}

export function inMemoryProviderLinks(): InMemoryProviderLinks {
  const links = new Map<string, string>()
  const key = (account: AccountId, provider: SocialProvider) => `${provider}:${account}`

  return {
    link(account, provider, subject) {
      const taken = [...links.entries()].some(
        ([held, linked]) => linked === subject && held.startsWith(`${provider}:`),
      )
      if (links.has(key(account, provider)) || taken) throw new Error('The link was not stored')
      links.set(key(account, provider), subject)
    },

    isLinked: async (account, provider) => links.has(key(account, provider)),

    unlink: async (account, provider) => links.delete(key(account, provider)),
  }
}
