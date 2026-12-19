import type { AccountId } from '../domain/ids'
import { toPasskeyRemovedEmail } from '../domain/passkeyEmail'
import type { AccountHookStores } from '../domain/ports'

/** What the note needs: the account's own address, and the sender. */
export type PasskeyRemovedNotePorts = Pick<AccountHookStores, 'accounts' | 'emails'>

/**
 * A passkey was deleted in the CMS (#1316, decision 0021): sends the account's own address, read
 * from the store, the same short note a resident's own removal does: the label, the time `at`, no
 * link. Nothing goes out for an account the store no longer holds or one with no address. A failure
 * rejects; the flows log it (`accountHookFlows.ts`).
 */
export async function notePasskeyRemoved(
  { accounts, emails }: PasskeyRemovedNotePorts,
  { account, label, at }: { account: AccountId; label: string; at: Date },
): Promise<void> {
  const to = await accounts.emailOf(account)
  if (!to) return
  await emails.send({ ...toPasskeyRemovedEmail({ label, at }), to })
}
