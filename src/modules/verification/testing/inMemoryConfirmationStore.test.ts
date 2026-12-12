import {
  describeConfirmationStoreContract,
  type ConfirmationStoreHarness,
} from './confirmationStoreContract'
import { fakeConfirmation, inMemoryConfirmationStore } from './inMemoryConfirmationStore'

/** The in-memory fake against the storage port's contract; ids follow the order records are given in. */
const harness: ConfirmationStoreHarness = (() => {
  let store = inMemoryConfirmationStore()
  let ids: Record<string, string> = {}
  return {
    async seed(records) {
      ids = Object.fromEntries(records.map(({ email }, index) => [email, String(index + 1)]))
      store = inMemoryConfirmationStore(
        records.map(({ email, token, confirmedAt = null, tokenExpiresAt = null }) => ({
          token,
          confirmation: fakeConfirmation({
            id: ids[email] ?? '',
            email,
            confirmedAt,
            tokenExpiresAt,
          }),
        })),
      )
      return { store, ids }
    },
    async replaceLink(email, token) {
      store.replaceLink(ids[email] ?? '', token)
    },
  }
})()

describeConfirmationStoreContract('the in-memory fake', async () => harness)
