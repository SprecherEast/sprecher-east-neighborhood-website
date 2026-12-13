import type { ItemId, Viewer } from '@/platform/lib'

import type { ConsentRequest } from './oauth/consent'
import type { Credential, NewCredential, OAuthClient } from './oauth/types'

/*
 * The sign-in's storage ports (decision 0026 §3.2, #1924): what the OAuth sign-in asks of the
 * store that keeps registered AI tools, their codes and tokens, and the agent accounts they act as,
 * in this area's own words. The OAuth library runs the protocol; these stores keep what it
 * remembers, and three of the rules the library leaves to its model rest on them: a code or
 * refresh token is spent by exactly one request (`spend`), a spent one used again ends its family
 * (`endFamily`, `isFamilyEnded`), and a token's client is read as it is now (`findBySecret`).
 *
 * Secrets: a store takes a secret only to derive what it keeps from it (an HMAC with the site's
 * secret, on Payload) and never keeps or hands back the secret itself; the core never hashes.
 * Ids are the kernel's opaque `ItemId`: the core only hands back an id a store gave, and a store
 * treats an id it never gave as naming nothing. The contract (`testing/oauthStoreContract.ts`)
 * holds every store to this; the time of a change is the caller's (`at`), never the store's clock.
 */

/** The AI tools an admin registered. */
export type ClientRegistry = {
  /**
   * The tool registered under this public id, or `null` when none is. A client that is switched
   * off or past its expiry comes back as stored: the rules judge it (`clientIsOn`).
   */
  findClient(clientId: string): Promise<OAuthClient | null>
}

/** Codes, access tokens and refresh tokens, each a credential of one family (one approval). */
export type CredentialStore = {
  /** Stores a new credential under what it derives from `credential.secret`, never the secret. */
  save(credential: NewCredential): Promise<void>

  /** The credential stored for this secret, with its client as it is now; `null` for any other secret. */
  findBySecret(secret: string): Promise<Credential | null>

  /**
   * Marks a code or refresh token spent at `at`, and says whether this call was the one that did:
   * of any number of calls on one credential, at once or not, exactly one answers `true`. An id the
   * store never gave spends nothing.
   */
  spend(id: ItemId, at: Date): Promise<boolean>

  /**
   * Ends every credential of the family stored so far, at `at`, in one step no other save can slip
   * between: a credential saved before it is ended by it, and one saved after it finds the family
   * ended (`isFamilyEnded`). A credential already ended keeps the moment it first ended.
   */
  endFamily(family: string, at: Date): Promise<void>

  /** Whether any credential of the family has been ended, which ends every one it holds or will hold. */
  isFamilyEnded(family: string): Promise<boolean>
}

/** The accounts a client acts as. Accounts' own reference replaces this (#1929). */
export type AgentAccounts = {
  /** Whether this account still exists and is an agent: a changed role ends its tokens. */
  isAgent(id: ItemId): Promise<boolean>

  /**
   * The account's display name, for the approval page to say which agent a tool acts as: never its
   * email address, and `null` when it has none or no account has this id.
   */
  displayName(id: ItemId): Promise<string | null>
}

/** The three stores the sign-in reads and writes. */
export type OAuthStores = {
  clients: ClientRegistry
  credentials: CredentialStore
  accounts: AgentAccounts
}

/**
 * The tickets the approval page carries to its buttons (CSRF defence, #1501): one signs the admin
 * and exactly the request shown, and expires. The signing and its secret are the adapter's, so no
 * use case holds the site secret (#1925).
 */
export type ConsentTickets = {
  /** A ticket for this admin and this request, issued at `now`. */
  issue(request: ConsentRequest, adminId: ItemId, now: Date): string
  /** Whether `ticket` was issued for exactly this admin and request, and is unexpired at `now`. */
  accepts(ticket: string, request: ConsentRequest, adminId: ItemId, now: Date): boolean
}

/**
 * Who is signed in on a request to the approval page, from its headers, or `null` for nobody. Only
 * an account counts, never an API key or token sent as a header, and a request from another site
 * signs nobody in, whatever the session cookie says.
 */
export type Viewers = {
  viewerOf(headers: Headers): Promise<Viewer | null>
}

/**
 * What a storage adapter offers the composition root (decision 0026, rule L12): the store itself
 * for this request (`storage`), the sign-in's stores, tickets and viewers on it, and, until the
 * authorization server has its own port (#1926), the OAuth library's model (`Model`) answered from
 * those stores for the MCP address `resource`. `data/adapter.ts` exports exactly one value of this
 * type, and nothing else.
 */
export type AgentsAdapter<Storage, Model> = {
  storage(): Promise<Storage>
  oauthStores(storage: Storage): OAuthStores
  oauthModel(storage: Storage, resource: string): Model
  consentTickets(storage: Storage): ConsentTickets
  viewers(storage: Storage): Viewers
}
