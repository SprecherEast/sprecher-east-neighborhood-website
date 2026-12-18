import { ROLES, type Role } from '@/platform/lib'

import type { AccountId } from '../domain/ids'
import type { ResendCount } from '../domain/verificationResends'
import type { SeedAccount } from './accountStoreContract'
import { testAccountId } from './ids'

/*
 * The accounts the in-memory store holds (`inMemoryAccountStore.ts`), shared by its parts: the
 * password flows and sessions there, and the sign-ups (`inMemorySignUpStore.ts`). Split out of
 * the store so each part stays small (#1891).
 */

/** A session an account holds: when that sign-in began, and until when it lasts (epoch ms). */
export type HeldSession = { since: Date; until: number }

/** An account as the in-memory store holds it. */
export type Held = {
  id: AccountId
  email: string
  password: string
  name: string | null
  role: Role
  confirmed: boolean
  failedTries: number
  lockedUntil: number
  link: { token: string; expires: number } | null
  /** Each session the account holds, by its id. */
  sessions: Map<string, HeldSession>
  /** When the account was made, for removing an unfinished sign-up. */
  createdAt: number
  /** The confirmation link it holds, if any. */
  confirmation: { token: string; setsPassword: boolean } | null
  /** The link that confirmed it, once remembered. */
  confirmedWith: string | null
  resends: ResendCount
}

export type HeldAccounts = {
  /** Holds a new account, signed in nowhere; `confirmed: false` is one never confirmed. */
  hold(account: SeedAccount): Held
  /** The account that uses `email`, in any case, if one does. */
  byEmail(email: string): Held | undefined
  /** The account with this id, if the store still holds it. */
  withId(id: AccountId): Held | undefined
  /** The account holding this confirmation link, if any. */
  holding(token: string): Held | undefined
  /** Every account held. */
  all(): Held[]
  /** Forgets the account. */
  remove(account: Held): void
  /** A new token for a link or a session, named for `what`, never given before. */
  next(what: string): string
}

/** An address as the store looks it up: trimmed and in lower case, as Payload does. */
export const toKey = (email: string) => email.trim().toLowerCase()

/** The accounts `seed` names, held in that order. */
export function heldAccounts(seed: SeedAccount[]): HeldAccounts {
  const held = new Map<string, Held>()
  let made = 0
  let issued = 0
  const all = () => [...held.values()]

  const accounts: HeldAccounts = {
    hold({ name, role = ROLES.guest, confirmed = true, email, password }) {
      const account: Held = {
        id: testAccountId(++made),
        email: toKey(email),
        password,
        name: name ?? null,
        role,
        confirmed,
        failedTries: 0,
        lockedUntil: 0,
        link: null,
        sessions: new Map(),
        createdAt: Date.now(),
        confirmation: null,
        confirmedWith: null,
        resends: { resends: 0, since: null },
      }
      held.set(account.email, account)
      return account
    },
    byEmail: (email) => held.get(toKey(email)),
    withId: (id) => all().find((account) => account.id === id),
    holding: (token) => all().find(({ confirmation }) => confirmation?.token === token),
    all,
    remove: (account) => void held.delete(account.email),
    next: (what) => `${what}-${String(++issued).padStart(16, '0')}`,
  }
  for (const account of seed) accounts.hold(account)
  return accounts
}
