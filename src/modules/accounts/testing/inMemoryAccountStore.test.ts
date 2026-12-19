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
      linkProvider: async (account, provider, subject) =>
        store.providerLinks.link(account, provider, subject),
      lastResetLink: store.lastResetLink,
      lastConfirmationLink: signUps.lastConfirmationLink,
      useBrowser: store.useBrowser,
      idOf: store.idOf,
    }
  },
}

describeAccountStoreContract('the in-memory fake', async () => harness)
