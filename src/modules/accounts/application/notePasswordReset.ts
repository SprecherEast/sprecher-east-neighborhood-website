import type { AccountId } from '../domain/ids'
import type { AccountHookStores } from '../domain/ports'
import { toPasswordResetNote } from '../domain/passwordResetNote'
import { SOCIAL_PROVIDERS } from '../domain/socialSignIn'

/**
 * After a password reset (#1353, decision 0020), sends the account's own address, read from the
 * store, what can still log in: a reset ends every session but keeps a connected Google login and
 * the passkeys (the owner's choice, 2026-12-05), so this list is how the owner spots one they don't
 * recognize. The time is `at`. Nothing goes out, and nothing more is read, for an account the store
 * no longer holds or one with no address. A failure rejects; the flows log it
 * (`accountHookFlows.ts`).
 */
export async function notePasswordReset(
  { accounts, passkeys, providerLinks, emails }: AccountHookStores,
  { account, at }: { account: AccountId; at: Date },
): Promise<void> {
  const to = await accounts.emailOf(account)
  if (!to) return
  const linked = await Promise.all(
    SOCIAL_PROVIDERS.map((provider) => providerLinks.isLinked(account, provider)),
  )
  const providers = SOCIAL_PROVIDERS.filter((_, index) => linked[index])
  const list = (await passkeys.listFor(account)).map(({ label, addedAt }) => ({ label, addedAt }))
  await emails.send({ ...toPasswordResetNote({ at, providers, passkeys: list }), to })
}
