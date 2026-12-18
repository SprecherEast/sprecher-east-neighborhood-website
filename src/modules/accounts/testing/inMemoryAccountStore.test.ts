import { describeAccountStoreContract, type AccountStoreHarness } from './accountStoreContract'
import { inMemoryAccountStore } from './inMemoryAccountStore'

/** The in-memory fake against the Accounts storage port's contract: a fresh store for each seed. */
const harness: AccountStoreHarness = {
  async seed(accounts) {
    const store = inMemoryAccountStore(accounts)
    const { signUps } = store
    return {
      store,
      signUps,
      sessions: store.sessions,
      lastResetLink: store.lastResetLink,
      lastConfirmationLink: signUps.lastConfirmationLink,
      useBrowser: store.useBrowser,
    }
  },
}

describeAccountStoreContract('the in-memory fake', async () => harness)
