import type { OutgoingEmail, WebRequest } from '@/platform/lib'

import type { SignInValues } from './credentials'
import type { AccountId } from './ids'
import type { PasskeyCeremony, PasskeyChallenges, PasskeyStore } from './passkeyPorts'
import type { RelyingParty } from './passkeys'
import type { SocialFlow } from './socialCookies'
import type { SignInStanding, SocialProfile, SocialProvider } from './socialSignIn'
import type { SignUpStore } from './signUpPorts'
import type { AccountNames, AgentAccounts } from './accountReference'
import type { CurrentUser } from './types'

/*
 * The Accounts storage port (decision 0026 §3.2, #1838, #1884, #1886, #1888, #1890, #1891,
 * #1893, #1895, #1896, #1898): what the password, sign-up and confirmation flows, the sessions,
 * adding, listing, removing and signing in with passkeys, the Google card, connecting Google and
 * signing in with it ask of a store of accounts, in their own words, and only that. Sign-up and
 * confirming are in `signUpPorts.ts`, the passkeys, their challenges and the ceremony in
 * `passkeyPorts.ts`. Payload's auth stays the engine behind it (0026 §5): it hashes the passwords,
 * keeps the sessions, locks an account after wrong passwords and makes the reset and confirmation
 * links; the Payload adapter reaches it and rebuilds none of it. The contract tests
 * (`testing/accountStoreContract.ts`) hold every store to these promises:
 *
 * - The account is the session's own, or the link's, never one a caller names. A password change
 *   reads it from the session of the browser that asks. Sign-up names an address, and the store
 *   decides everything about the account but its name, address and password. A confirmation link
 *   names its account by its token, the proof only the mailbox holds, so every confirmation member
 *   that changes an account is keyed by the token, and the store finds the account itself. The one
 *   member that takes an account is `rememberConfirmedLink`, because the store clears the token
 *   when it confirms: the use case hands back the account `findPendingConfirmation` answered for
 *   that token, and the member only keeps a record of the link. The account never reaches the
 *   visitor. The passkey store's members take an account too: the one the use case read from the
 *   session (`signInSession()`), never one a form sends. Signing in with a passkey reads the
 *   owner's standing and starts its session (`signInStanding`, `startFor`) for the account that
 *   holds the passkey the ceremony verified, the store's own answer, never one a caller names. The
 *   provider links take the account the use case read from the session, or the one that uses the
 *   address Google verified, never one a form sends. Signing in with a provider starts the
 *   session of the account the provider's identity is linked to, read from the links, or of the
 *   one the store makes for the address the provider verified (`createConfirmedFromProvider`),
 *   never one a caller names. A pending connection and a started sign-in are this browser's own.
 * - No answer a visitor gets tells whether an address has an account. Sending a reset link answers
 *   the same for every address, and a sign-in has one refusal, whichever check failed. Sign-up's
 *   `address-taken` stays with the use case, which answers it like `created`. The answers are the
 *   same but their timing is not: a new address answers more slowly than a taken one, since the
 *   store hashes its password and mails its link before it answers (tracked in #290).
 * - Every answer is an outcome in these words, never the store's error. A store throws only when it
 *   fails on its own side: a use case answers that as a server error, the one failure it logs, and
 *   forgot password, which sends after its answer has gone out, logs it from the background task.
 *   Sign-up logs it too, removes the unfinished account and still answers as for any address.
 *
 * "This browser" is the one the request comes from: the store keeps its sign-in, and a sign-in in
 * one browser is not one in another.
 */

/** How a password sign-in ended. `refused` never says which check failed. */
export type PasswordSignInOutcome = 'signed-in' | 'refused'

/**
 * How setting a password from a reset link ended: `invalid-link` for a link that is unknown, used
 * or past its lifetime; `rejected` when the store won't take the new password.
 */
export type PasswordResetOutcome = 'set' | 'invalid-link' | 'rejected'

/**
 * How changing this browser's account's password ended: nobody is signed in here (`signed-out`),
 * the current password was refused (`wrong-password`, also for a locked account), or the store
 * won't take the new one (`rejected`).
 */
export type PasswordChangeOutcome = 'changed' | 'signed-out' | 'wrong-password' | 'rejected'

export type AccountStore = {
  /**
   * Mails a reset link to the account that uses `email`, if one does and its address is confirmed;
   * otherwise it does nothing, and answers the same.
   */
  sendResetLink(email: string): Promise<void>

  /**
   * Sets `newPassword` on the account a reset link was mailed to, from the link's `token`. A link
   * works once, for its lifetime (`RESET_LINK_LIFETIME_MS`). Setting the password unlocks the
   * account and ends every session it has, and signs no browser in: the person signs in next.
   */
  setPasswordFromLink(link: { token: string; newPassword: string }): Promise<PasswordResetOutcome>

  /**
   * Signs this browser in to the account that uses `email` (in any case), when `password` is its
   * own and the account may sign in: it is confirmed and not locked. Wrong passwords count towards
   * locking it. A sign-in lasts two hours, or a week with `rememberMe` ("Keep me signed in").
   */
  signIn(credentials: SignInValues): Promise<PasswordSignInOutcome>

  /**
   * Sets `newPassword` on the account signed in in this browser, once `currentPassword` is its own.
   * Its other sessions end; this browser stays signed in.
   */
  changeOwnPassword(change: {
    currentPassword: string
    newPassword: string
  }): Promise<PasswordChangeOutcome>

  /**
   * What signing in by a way that isn't a password needs to know about an account (#1893): its
   * role, whether its address is verified, and until when it is locked; `null` for an account
   * the store doesn't hold. It only reads, and the use case never shows it to the visitor.
   */
  signInStanding(account: AccountId): Promise<SignInStanding | null>

  /**
   * The account that uses `email` and its standing (#1896), or `null` when none does: the
   * password step reads it for the address Google verified, never one a form sends. It only
   * reads, and the use case never shows it to the visitor.
   */
  findByEmail(email: string): Promise<{ account: AccountId; standing: SignInStanding } | null>

  /**
   * Whether `password` is the own password of the account that uses `email`, checked as a sign-in
   * checks it: a wrong one counts towards locking the account, and an unknown address, a locked or
   * an unconfirmed account answer `false` like a wrong password. Signs no browser in (#1896).
   */
  isPasswordFor(email: string, password: string): Promise<boolean>

  /**
   * Makes the account for a provider's identity whose address no account uses (#1898), and answers
   * it: a guest, its address confirmed because the provider verified it, so it is mailed no link,
   * with the provider's name and a password nobody knows, linked to that identity. It signs no
   * browser in. The caller checked that the provider verified the address and that no account
   * uses it or holds the identity; when one does after all, it throws and makes nothing.
   */
  createConfirmedFromProvider(identity: PendingLink & { name: string | null }): Promise<AccountId>

  /**
   * The account's own address, as stored, or `null` for an account the store doesn't hold or one
   * with none (#1901): where its notes go. It only reads, and never by a visitor's request.
   */
  emailOf(account: AccountId): Promise<string | null>
}

/**
 * The account signed in in this browser, its address, and when this sign-in began: the start of
 * the session itself, so staying signed in never makes an old sign-in look new. `null` when the
 * time can't be read, which counts as not recent (`isRecentSignIn`).
 */
export type SignInSession = { accountId: AccountId; email: string; signedInAt: Date | null }

/**
 * Who is signed in in this browser, signing it in to an account and signing it out (#1888,
 * #1893). The account read is the session's own: no reading member takes an account or an
 * address, so nothing a form or a caller sends can name one. `startFor` takes an account a check
 * proved, never one from input: the owner of the passkey the ceremony verified, the account
 * whose password the Google password step checked (#1896), or the account a provider's identity
 * is linked to or the store just made for it (#1898). A session ends when it is signed out, when
 * its time runs out, or when the account's password is reset (`setPasswordFromLink`); from then
 * on `current()` and `signInSession()` answer null, whatever the browser still sends. A sign-in
 * in one browser is not one in another, and neither is a sign-out.
 */
export type Sessions = {
  /** The account signed in in this browser while its session lasts, or null for nobody. */
  current(): Promise<CurrentUser | null>

  /**
   * The same account with when this browser's sign-in began, for a step that needs a recent
   * sign-in (#1890), or null for nobody. Read afresh at each call, never remembered, so the check
   * sees this moment.
   */
  signInSession(): Promise<SignInSession | null>

  /**
   * Signs this browser in to `account` with a new session that starts now, as a password sign-in
   * would once the password matched: for two hours, or a week with `rememberMe` ("Keep me signed
   * in"). It checks nothing about the account: the caller decided it may be signed in to. Throws
   * for an account the store doesn't hold, and signs nobody in.
   */
  startFor(account: AccountId, options: { rememberMe: boolean }): Promise<void>

  /**
   * Signs this browser out: its session ends and the browser forgets it, even when the session is
   * already gone or the store fails to end it (it then throws once the browser is signed out).
   * Signing out a browser where nobody is signed in is fine and changes nothing.
   */
  end(): Promise<void>
}

/**
 * The identities from sign-in providers linked to accounts (#1895, #1896), as the Google card on
 * the account page reads and clears them and connecting Google writes them. Each member takes the
 * account the use case read from the session, or the one whose password the password step
 * checked, never one a form or a caller names. Linking and removing carry the account in their own
 * condition, so they never touch another account's link, whatever the caller checked before. An
 * account the store never gave has no link. An identity is on one account at most.
 */
export type ProviderLinks = {
  /** Whether the account has an identity from `provider` linked now. */
  isLinked(account: AccountId, provider: SocialProvider): Promise<boolean>

  /** The account `provider`'s identity `subject` is linked to now, or `null` for none. */
  accountLinkedTo(provider: SocialProvider, subject: string): Promise<AccountId | null>

  /**
   * Links `subject` from `provider` to the account, only while the account has no identity from
   * `provider` and no account holds `subject`, in one conditional write, and answers whether it
   * did: otherwise it answers `false` and changes nothing, so an identity linked to one account is
   * never moved to another, and of two links at the same moment at most one answers `true`.
   */
  link(account: AccountId, provider: SocialProvider, subject: string): Promise<boolean>

  /**
   * Removes the account's identity from `provider`, only while it has one, in one conditional
   * write, and answers whether it did: an account with none answers `false` and changes nothing,
   * and of two removals at the same moment at most one answers `true`. Other accounts' links stay
   * as they are. The provider's identity is then on no account, so it can be linked again.
   */
  unlink(account: AccountId, provider: SocialProvider): Promise<boolean>
}

/** What a provider said, kept while the person enters their password to connect it (#1896). */
export type PendingLink = { provider: SocialProvider; subject: string; email: string }

/**
 * A provider's checked answer, parked for this browser while the person enters the password of
 * the account that uses its address (#1338, #1896): the stored answer and the browser's copy of
 * it are two things, as the row and the signed cookie are on Payload. It lasts the flow's ten
 * minutes (`PENDING_LINK_TTL_MS`) and is used once, only from the browser it was parked for.
 * The browser's copy is the one a started sign-in uses (`SignInFlows`; one cookie on Payload): a
 * browser holds one of the two, so a sign-in started later ends the parked answer, and a take of
 * either uses up whichever this browser holds (#1898).
 */
export type PendingLinks = {
  /**
   * Parks what the provider said for this browser at `now` (#1898), as the sign-in callback does
   * when an account already uses its verified address: the answer `takeForThisBrowser` then
   * gives. A later one replaces this browser's copy, and so does a sign-in started later.
   */
  openForThisBrowser(link: PendingLink, now: Date): Promise<void>

  /**
   * Whether this browser holds a parked answer that is unused and within its lifetime at `now`.
   * It only reads, so a page can say an answer ran out before the person types.
   */
  isOpenForThisBrowser(now: Date): Promise<boolean>

  /**
   * Uses up this browser's parked answer and answers what the provider said, or `null` when it is
   * missing, used, another browser's or past its lifetime at `now`. The browser's copy is used up
   * whatever it answers, a started sign-in included, and of two takes at the same moment at most
   * one answers it.
   */
  takeForThisBrowser(now: Date): Promise<PendingLink | null>
}

/**
 * A sign-in provider's protocol (#1898): the checks a new sign-in keeps, where to send the person,
 * and checking the provider's answer. It wraps a library (`openid-client` for Google), not a
 * store, so it has no contract suite: the library's own tests are its proof
 * (`data/oauthProviders.test.ts`).
 */
export type SignInProviders = {
  /**
   * New random checks (`state`, a PKCE verifier and a `nonce`) for a sign-in with `provider`,
   * bound to `linkTo`, the signed-in account a flow connects the provider to, or `null` for a
   * sign-in.
   */
  newFlow(provider: SocialProvider, linkTo: AccountId | null): SocialFlow

  /** Where to send the person to sign in, carrying the flow's checks; throws when unreachable. */
  authorizationUrl(flow: SocialFlow, redirectUri: string): Promise<URL>

  /**
   * What the provider said about the person, from its answer at `callbackUrl` (this site's own
   * address with the answer's query string), once every check of `flow` passed; throws when one
   * fails, the person cancelled, or the provider doesn't answer.
   */
  finishAuthorization(flow: SocialFlow, callbackUrl: URL): Promise<SocialProfile>
}

/**
 * The sign-ins this browser started (#1898), kept in the browser itself (a signed cookie on
 * Payload) while the person is at the provider: a flow lasts ten minutes (`SOCIAL_FLOW_TTL_MS`),
 * is read back only by the browser that started it, and only once. It shares the browser's one
 * copy with a parked answer (`PendingLinks`; the same cookie on Payload): a browser holds one of
 * the two, so either replaces the other, and taking either uses up whichever it holds.
 */
export type SignInFlows = {
  /** Keeps `flow` in this browser from `now`; a later one, or a parked answer, replaces it. */
  rememberInThisBrowser(flow: SocialFlow, now: Date): Promise<void>

  /**
   * The flow this browser started, or `null` when it holds none, or one past its lifetime at
   * `now`. The browser's copy is used up whatever it answers, a parked answer included, so a flow
   * is taken once.
   */
  takeFromThisBrowser(now: Date): Promise<SocialFlow | null>
}

/**
 * What a storage adapter offers the composition root (decision 0026, rule L12): its store of
 * accounts, its sign-ups, its sessions, its passkeys with their challenges and ceremony, the
 * relying party passkeys use (`null` while they are off), the accounts' provider links (#1895),
 * the answers parked while the password step waits (#1896), the sign-in providers and the flows
 * this browser started (#1898), the notes it mails to an account's own address (#1982), and where
 * the store's own admin screens open, which the header links staff to (#378), for one request:
 * `AccountsRequestAdapter` gives it.
 */
export type AccountsAdapter = {
  accounts: AccountStore
  signUps: SignUpStore
  sessions: Sessions
  passkeys: PasskeyStore
  challenges: PasskeyChallenges
  ceremony: PasskeyCeremony
  relyingParty(): RelyingParty | null
  providerLinks: ProviderLinks
  pendingLinks: PendingLinks
  providers: SignInProviders
  signInFlows: SignInFlows
  notes: AccountNotes
  /** The accounts AI agents act as (#1928), for the app shell to hand AI agent access. */
  agentAccounts: AgentAccounts
  adminPath: string
}

/**
 * The storage adapter as the entry files bind it (rule L12, #1899): its stores for the request
 * they answer, read and answered through the kernel's Web request port, so the stores import no
 * framework and the browser a session, a challenge or a flow belongs to is the request's own.
 * `server.ts` and `actions.ts` hand it the Next.js adapter. `data/adapter.ts` exports exactly one
 * value of this type, and nothing else. `HookRequest` is the CMS's own request, which this layer
 * never reads (as Contact forms' adapter takes it, #1881); nor does it read `Store` and
 * `StoredUser`, the CMS itself and an account as it stores one.
 */
export type AccountsRequestAdapter<HookRequest, Store = unknown, StoredUser = unknown> = {
  /** The stores for this request; the same ones each time it is asked for the same request. */
  on(request: WebRequest): AccountsAdapter
  /**
   * The account references another area names accounts by (#1880): the names, read inside the
   * CMS's own request (its transaction), which the composition root hands that area.
   */
  namesFor(request: HookRequest): AccountNames
  /** The accounts AI agents act as (#1928), read inside the CMS's own request (its transaction). */
  agentAccountsFor(request: HookRequest): AgentAccounts
  /**
   * The stored account an agent's credential acts as, or null when it is gone or no longer an
   * agent's (#1928): for the CMS's own access checks alone, bound in `cms.ts`, never for a core.
   */
  agentUser(store: Store, id: AccountId): Promise<StoredUser | null>
  /**
   * The stores the CMS hooks' flows run on (#1901), inside the hook's own request (its
   * transaction). They read an account and mail its own address, and touch no browser, so a hook
   * gets them for the admin's operations, the REST routes and the Local API alike.
   */
  hooksFor(request: HookRequest): AccountHookStores
  /**
   * The checks and clean-up the CMS hooks and retention tasks run (#1902), inside the hook's or
   * task's own request (its transaction), on the same terms as `hooksFor`.
   */
  housekeepingFor(request: HookRequest): AccountHousekeeping
  /**
   * The emails Payload sends with a token it made (#2107), which `cms.ts` hands the collection's
   * auth settings; the sign-up resend sends the same one.
   */
  linkEmails: AccountLinkEmails
}

/**
 * What the CMS hooks' notes read and mail through (#1901): an account's own address, its
 * passkeys and its provider links, and the notes (#1982). Only reading members, so a note can
 * change nothing.
 */
export type AccountHookStores = {
  accounts: Pick<AccountStore, 'emailOf'>
  passkeys: Pick<PasskeyStore, 'listFor'>
  providerLinks: Pick<ProviderLinks, 'isLinked'>
  notes: Pick<AccountNotes, 'passkeyRemoved' | 'passwordReset'>
}

/** A passkey as a note lists it: its label and the day it was added. */
export type NotedPasskey = { label: string; addedAt: Date }

/**
 * The notes Accounts mails to an account's own address, in the core's words (decision 0026 §3.2,
 * the owner's decision of 2026-12-13 on #1904, #1982): which note, to whom, and the facts it
 * names, never its wording, its layout or a link, which the adapter writes from the message
 * catalog, so another front end or language writes its own. `to` is the account's own address as
 * the store or the session gave it, never one a form or a caller sends. A note that fails to send
 * rejects, and the use case decides what that means: each logs it and never undoes what the note
 * is about. The contract (`data/accountNotes.test.ts`) pins every note the adapter sends.
 */
export type AccountNotes = {
  /** A passkey named `label` was added to the account at `at`. */
  passkeyAdded(note: { to: string; label: string; at: Date }): Promise<void>
  /** A passkey named `label` was removed from the account at `at`, by its owner or an admin. */
  passkeyRemoved(note: { to: string; label: string; at: Date }): Promise<void>
  /** Google was connected to the account at `at`. */
  googleConnected(note: { to: string; at: Date }): Promise<void>
  /** Google was disconnected from the account at `at`. */
  googleDisconnected(note: { to: string; at: Date }): Promise<void>
  /**
   * The account's password was reset at `at`; `providers` and `passkeys` are what can still log
   * in, each listed on its own line.
   */
  passwordReset(note: {
    to: string
    at: Date
    providers: readonly SocialProvider[]
    passkeys: readonly NotedPasskey[]
  }): Promise<void>
}

/**
 * The two emails that carry a token Payload made (#2107): Payload's forgot-password and verify
 * operations send them, and the sign-up resend sends the confirmation with a new token. The core
 * names only which email and the token; the adapter writes the wording from the message catalog
 * and the link from the site's configured address and its own page, never the request's Host, so
 * another front end brings its own. Each answers the same whoever the token is for, and the token
 * goes only into the link. The contract (`data/linkEmails.test.ts`) pins both.
 */
export type AccountLinkEmails = {
  /** The email with the link that sets a new password, for the reset token Payload just made. */
  reset(token: string): OutgoingEmail
  /** The email with the link that confirms a new account, for its verification token. */
  confirm(token: string): OutgoingEmail
}

/** Where a flow reports what went wrong without stopping: the CMS's logger, in tests a spy. */
export type AccountLog = {
  error(message: string): void
}

/**
 * What Accounts' CMS hooks ask of the core, in the area's own words (decision 0026 §3.2, the
 * owner's decision of 2026-12-12 on #1809, #1901): a hook knows only this port, and `cms.ts`, the
 * CMS's composition root, binds it to the use cases and the adapter for each request
 * (`application/accountHookFlows.ts`). Each note goes to the account's own address, read from the
 * store, and a failure is logged and never reaches the operation the hook runs in: both always
 * resolve.
 */
export type AccountHookFlows = {
  /** A passkey of `account` was deleted in the CMS: mails the account its label and the time. */
  passkeyWasRemoved(removed: { account: AccountId; label: string }): Promise<void>
  /** The account's password was reset: mails it what can still log in. */
  passwordWasReset(account: AccountId): Promise<void>
}

/**
 * The checks and clean-up Accounts' CMS hooks and retention tasks run on the stored accounts and
 * their short-lived rows (#1902): plain reads and deletes, so `cms.ts` binds each to the store's
 * own member with no use case between (decision 0016). The rules stay in the hooks: "the first
 * account is an admin, except from sign-up" and "no reset email while unconfirmed" only ask these.
 * Unlike the notes, a failure is thrown, so the operation or the task it runs in fails with it.
 * The contract tests (`testing/contract/housekeeping.ts`) hold every store to these promises.
 */
export type AccountHousekeeping = {
  /** Whether the store holds no account yet, so the one being made is the first (#354). */
  isFirstAccount(): Promise<boolean>
  /**
   * Whether the account that uses `email` (in any case, spaces around it ignored, as Payload's
   * forgot password looks it up) has never confirmed its address (#187); `false` for a confirmed
   * account and for an address no account uses.
   */
  isAwaitingConfirmation(email: string): Promise<boolean>
  /** Those of `emails` (as stored, in lower case) that an account uses (#274). */
  addressesWithAccounts(emails: readonly string[]): Promise<ReadonlySet<string>>
  /** Deletes `account`'s passkeys and the challenges issued for it, and no one else's (#1313). */
  forgetPasskeysOf(account: AccountId): Promise<void>
  /** Deletes the passkey challenges whose time ran out before `now`, and says how many. */
  deleteExpiredChallenges(now: Date): Promise<number>
  /**
   * Deletes Google's answers parked for the password step whose time ran out before `now`, and
   * says how many.
   */
  deleteExpiredLinkRequests(now: Date): Promise<number>
}

/**
 * Everything a CMS hook or retention task asks of the core for its own request (#1901, #1902):
 * the notes' flows and the housekeeping. `cms/flows.ts` names the binding, `cms.ts` makes it.
 */
export type AccountCmsFlows = AccountHookFlows & AccountHousekeeping
