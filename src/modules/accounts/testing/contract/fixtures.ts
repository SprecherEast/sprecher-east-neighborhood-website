import type { AccountId } from '../../domain/ids'
import type { AccountStore } from '../../domain/ports'
import type { SeedAccount, Seeded } from '../accountStoreContract'

/** The accounts the contract's cases use. */
export const ADA = { email: 'ada@example.com', password: 'ada-password-for-contract' }
export const GRACE = { email: 'grace@example.com', password: 'grace-password-for-contract' }
/** An account whose address was never confirmed. */
export const UNCONFIRMED = {
  email: 'unconfirmed@example.com',
  password: 'unconfirmed-password-for-contract',
}
export const NOBODY = 'nobody@example.com'
/** A named editor, staff: the session answers its name and role. */
export const EDITH = {
  email: 'edith@example.com',
  password: 'edith-password-for-contract',
  name: 'Edith Editor',
  role: 'editor',
} as const

/** An AI agent's account: it may never be signed in to but with its MCP key. */
export const AGENT = {
  email: 'agent@example.com',
  password: 'agent-password-for-contract',
  role: 'agent',
} as const

/** A confirmation link no account was ever mailed, shaped like a real one. */
export const UNKNOWN_LINK = '0123456789abcdef0123456789abcdef01234567'

/** Someone signing up with an address no account uses. */
export const NEWCOMER = {
  name: 'New Neighbor',
  email: 'newcomer@example.com',
  newPassword: 'newcomer-password-for-contract',
}

/** Ada, Grace and the unconfirmed account. */
export const ACCOUNTS: SeedAccount[] = [ADA, GRACE, { ...UNCONFIRMED, confirmed: false }]

export const NEW_PASSWORD = 'a-brand-new-password-1'

/** A minute, for the cases that move the clock. */
export const MINUTE = 60_000
export const WRONG_PASSWORD = 'not-the-password-at-all'

/** Wrong passwords enough to lock any account, and more. */
export const MANY_TRIES = 10

/** Signs in with a password and no "Keep me signed in". */
export const signIn = (store: AccountStore, email: string, password: string) =>
  store.signIn({ email, password, rememberMe: false })

/**
 * Whether anyone is signed in in this browser, asked the one way the port can answer it without
 * changing anything: a password change with a wrong current password. It counts as one wrong
 * password, so a case asks it at most twice per account.
 */
export async function isSignedInHere(store: AccountStore): Promise<boolean> {
  const outcome = await store.changeOwnPassword({
    currentPassword: WRONG_PASSWORD,
    newPassword: NEW_PASSWORD,
  })
  return outcome !== 'signed-out'
}

/** Tries wrong passwords on `email` until the store must have locked it. */
export async function lockOut(store: AccountStore, email: string): Promise<void> {
  for (let i = 0; i < MANY_TRIES; i++) await signIn(store, email, WRONG_PASSWORD)
}

/** The token of the last link the store mailed to `email`, which the case expects it to have mailed. */
export function mailedLink(lastLink: (email: string) => string | null, email: string) {
  const token = lastLink(email)
  if (!token) throw new Error(`No link was mailed to ${email}`)
  return token
}

/**
 * Signs `account` in in browser `browser`, which the store then answers, and gives its id, read
 * from that browser's session: the contract never makes an account id itself.
 */
export async function signInAs(
  { store, sessions, useBrowser: answerFrom }: Pick<Seeded, 'store' | 'sessions' | 'useBrowser'>,
  browser: string,
  { email, password }: { email: string; password: string },
): Promise<AccountId> {
  answerFrom(browser)
  if ((await signIn(store, email, password)) !== 'signed-in')
    throw new Error(`${email} can't sign in`)
  const session = await sessions.signInSession()
  if (!session) throw new Error(`${email} is not signed in`)
  return session.accountId
}
