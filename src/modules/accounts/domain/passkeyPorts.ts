import type {
  ExistingCredential,
  PasskeyCreationOptions,
  RegistrationAnswer,
  VerifiedPasskey,
} from './addPasskey'
import type { AccountId, PasskeyId } from './ids'
import type { ChallengePurpose, NewPasskey, RelyingParty, StoredPasskey } from './passkeys'
import type {
  AuthenticationAnswer,
  PasskeyRequestOptions,
  StoredCredential,
  VerifiedAnswer,
} from './signInWithPasskey'

/*
 * The passkey part of the Accounts storage port (`ports.ts`, decision 0026 §3.2): an account's
 * saved passkeys (#1890), the one-time challenges a ceremony is checked against, and the ceremony
 * itself, the WebAuthn library's halves for adding a passkey (#1891) and signing in with one
 * (#1893). Every member that reads or changes an account's passkeys takes the account: adding,
 * listing and removing read it from the session (`signInSession()`), and signing in from the
 * passkey the answer names once the ceremony verified it, never from a form or a caller. The
 * contract's cases in `testing/contract/passkeys.ts`, `testing/contract/passkeyUse.ts` and
 * `testing/contract/challenges.ts` hold every store to these promises; the ceremony is a library,
 * not a store, so its proof is the library's own tests on a software authenticator
 * (`data/webauthn.*.test.ts`).
 */

/**
 * How saving a passkey ended: `credential-taken` when a passkey with its credential ID is stored
 * already, on any account; that one stays as it was, so no one can replace another's key.
 */
export type SavePasskeyOutcome = 'saved' | 'credential-taken'

/**
 * An account's saved passkeys (#1890, #1891). A passkey the store never gave, or one that is gone,
 * names nothing. Removing carries the account in its own condition, so it never removes another
 * account's passkey, whatever the caller checked before.
 */
export type PasskeyStore = {
  /** The account's passkeys, oldest first; none for an account that has none. */
  listFor(account: AccountId): Promise<StoredPasskey[]>

  /** How many passkeys the account has now, for the cap. */
  countFor(account: AccountId): Promise<number>

  /** The passkey with this id, on whichever account, or `null` when the store holds none. */
  find(passkey: PasskeyId): Promise<StoredPasskey | null>

  /** The passkey with this credential ID, on whichever account, or `null` when none has it. */
  findByCredentialId(credentialId: string): Promise<StoredPasskey | null>

  /**
   * The account's user handle, which its passkeys carry: made on the first ask, random and
   * opaque, never the address or the account's id, and the same value on every later ask, also
   * when two asks come at the same moment.
   */
  userHandleFor(account: AccountId): Promise<string>

  /**
   * The account's user handle as stored, or `null` while it has none (or the store holds no such
   * account): it only reads, so signing in never makes one.
   */
  findUserHandle(account: AccountId): Promise<string | null>

  /**
   * Records a use of the passkey at `now`: the time always, and the signature counter only when
   * `counter` is higher than the stored one, so two uses finishing at once can't lower it and one
   * that always reports zero keeps zero. Answers whether the counter went up; a passkey the store
   * doesn't hold answers `false` and changes nothing.
   */
  recordUse(passkey: PasskeyId, counter: number, now: Date): Promise<boolean>

  /**
   * Stores a new passkey on `passkey.accountId`, added now. It only ever adds: a credential ID
   * stored already answers `credential-taken` and changes nothing, also for two saves at once.
   */
  save(passkey: NewPasskey): Promise<SavePasskeyOutcome>

  /**
   * Removes the passkey only while it is this account's, and answers whether it did: another
   * account's passkey, an unknown one and one already removed answer `false` and change nothing.
   * Two removals of one passkey at the same moment may both answer `true`.
   */
  removeOwn(account: AccountId, passkey: PasskeyId): Promise<boolean>
}

/** A challenge as this browser takes it back: what the answer is checked against, and for whom. */
export type BrowserChallenge = { challenge: string; account: AccountId | null }

/**
 * The one-time challenges of a passkey ceremony, each tied to the browser it was issued to
 * (#1891). A challenge lives `CHALLENGE_TTL_MS` from when it was issued, is taken at most once,
 * and only by its own browser and for its own purpose; a browser holds one challenge at a time.
 */
export type PasskeyChallenges = {
  /**
   * Keeps the challenge the ceremony made for `purpose`, for `account` (adding one) or none
   * (signing in), and ties it to this browser in place of any it held, from `now`.
   */
  issue(challenge: {
    purpose: ChallengePurpose
    challenge: string
    account: AccountId | null
    now: Date
  }): Promise<void>

  /**
   * Uses up this browser's challenge and answers it, or `null` when the browser holds none, it was
   * issued for another purpose, its time ran out by `now`, or it was taken already. The browser's
   * copy is used up either way, so one challenge serves one answer.
   */
  takeForThisBrowser(take: {
    purpose: ChallengePurpose
    now: Date
  }): Promise<BrowserChallenge | null>
}

/**
 * What the options for adding a passkey are made for: the site, the name the passkey manager
 * shows, the account's user handle, and the passkeys it has, so the device isn't offered twice.
 */
export type RegistrationRequest = {
  relyingParty: RelyingParty
  userName: string
  userHandle: string
  existing: readonly ExistingCredential[]
}

/**
 * The WebAuthn ceremony, adding a passkey's half (#1891) and signing in's (#1893): an established
 * library behind a port, so the cryptography and the response checks (signature, challenge,
 * origin, relying party ID, user verification, the counter) stay the library's, and everything
 * about an account stays ours.
 */
export type PasskeyCeremony = {
  /** The options for the browser, and the random challenge the library made for them. */
  makeRegistrationOptions(
    request: RegistrationRequest,
  ): Promise<{ options: PasskeyCreationOptions; challenge: string }>

  /**
   * Checks the browser's answer against `challenge`, at the relying party's one origin and ID,
   * and answers the verified passkey, or `null` for every other outcome, so no failure says why.
   */
  verifyNewPasskey(check: {
    answer: RegistrationAnswer
    challenge: string
    relyingParty: RelyingParty
  }): Promise<VerifiedPasskey | null>

  /**
   * The options for signing in, naming no account and listing no credential (the passkeys are
   * discoverable), and the random challenge the library made for them.
   */
  makeAuthenticationOptions(request: {
    relyingParty: RelyingParty
  }): Promise<{ options: PasskeyRequestOptions; challenge: string }>

  /**
   * Checks a sign-in answer against `challenge` and the stored `credential`, at the relying
   * party's one origin and ID, with the screen lock required and a counter that isn't zero
   * required to go up. Answers the credential and its new counter, or `null` for every other
   * outcome, so no failure says why.
   */
  verifyPasskeyAnswer(check: {
    answer: AuthenticationAnswer
    challenge: string
    relyingParty: RelyingParty
    credential: StoredCredential
  }): Promise<VerifiedAnswer | null>
}
