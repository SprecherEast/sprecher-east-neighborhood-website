import {
  describeConfirmationStoreContract,
  type ConfirmationStoreHarness,
} from './confirmationStoreContract'
import { fakeConfirmation, inMemoryConfirmationStore } from './inMemoryConfirmationStore'

/** The in-memory fake against the storage port's contract; ids follow the order records are given in. */
const harness: ConfirmationStoreHarness = {
  async seed(records) {
    const ids = Object.fromEntries(records.map(({ email }, index) => [email, String(index + 1)]))
    const store = inMemoryConfirmationStore(
      records.map(({ email, token, confirmedAt = null, tokenExpiresAt = null, lastSentAt }) => ({
        token,
        lastSentAt,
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
}

describeConfirmationStoreContract('the in-memory fake', async () => harness)
