import { describeAccountStoreContract, type AccountStoreHarness } from './accountStoreContract'
import { inMemoryAccountStore } from './inMemoryAccountStore'
import { newPasskey } from './passkeyFixtures'

/** The in-memory fake against the Accounts storage port's contract: a fresh store for each seed. */
const harness: AccountStoreHarness = {
  async seed(accounts) {
    const store = inMemoryAccountStore(accounts)
    const { signUps } = store
    return {
      store,
      signUps,
      sessions: store.sessions,
      passkeys: store.passkeys,
      challenges: store.challenges,
      addPasskey: async (account, label) => store.passkeys.add(newPasskey(account, { label })),
      providerLinks: store.providerLinks,
      async linkProvider(account, provider, subject) {
        if (!(await store.providerLinks.link(account, provider, subject)))
          throw new Error('The link was not stored')
      },
      pendingLinks: store.pendingLinks,
      parkPendingLink: async (link, now) => store.pendingLinks.park(link, now),
      lastResetLink: store.lastResetLink,
      lastConfirmationLink: signUps.lastConfirmationLink,
      useBrowser: store.useBrowser,
      idOf: store.idOf,
    }
  },
}

describeAccountStoreContract('the in-memory fake', async () => harness)
