import 'server-only'

import { ADMIN_ROUTE } from '@/platform/payload/adminRoutes'

import type { AccountsAdapter } from '../domain/ports'
import { sendEmailToAccount } from './accountEmail'
import {
  confirmationRefusal,
  orRefusal,
  passwordChangeRefusal,
  resetRefusal,
  signInRefusal,
  signUpRefusal,
} from './failures'
import { takeChallengeCookie, saveChallengeCookie } from './passkeyChallengeCookie'
import { createChallenge, takeChallenge } from './passkeyChallenges'
import {
  countPasskeys,
  deleteOwnPasskey,
  findPasskeyByCredentialId,
  findPasskeyById,
  findUserHandle,
  getOrCreateUserHandle,
  listPasskeys,
  recordPasskeyUse,
  savePasskey,
} from './passkeys'
import { getPasskeyRelyingParty } from './passkeySettings'
import { sendResetLink, setPasswordFromLink } from './passwordReset'
import {
  endSession,
  getCurrentUser,
  getSignInSession,
  setOwnPassword,
  startSession,
  startSessionFor,
} from './session'
import {
  createResidentAccount,
  deleteFailedSignUp,
  findPendingVerification,
  recordVerifiedToken,
  resendVerification,
  setPasswordFromVerification,
  verifyAccountToken,
  wasVerifiedWithToken,
} from './signUp'
import { findAccountById, hasLinkedSubject, unlinkSubject } from './socialAccounts'
import {
  makeAuthenticationOptions,
  makeRegistrationOptions,
  verifyNewPasskey,
  verifyPasskeyAnswer,
} from './webauthn'

/*
 * The Payload adapter, as the composition root binds it (decision 0026 §1.4 and §3.2, rule L12):
 * the one data/ file `actions.ts` and `server.ts` may import, exporting one value of the port's
 * `AccountsAdapter` type and nothing else. Payload's auth does the work (hashing, sessions, the
 * lockout, reset tokens, 0026 §5); here its refusals become the port's outcomes (`failures.ts`),
 * and any other failure is thrown on for the use case to answer as a server error. The passkeys
 * are the stored rows' reads, insert, user handle, conditional counter update and conditional
 * delete (`passkeys.ts`), a challenge is its stored row and the signed cookie that ties it to this
 * browser, taken in that order (`passkeyChallenges.ts`, `passkeyChallengeCookie.ts`), the
 * ceremony is the WebAuthn library's wrapper (`webauthn.ts`), the relying party the server setting
 * (`passkeySettings.ts`), an owner's standing the account's stored row and its provider links
 * that row's provider column, read and cleared in one conditional write (`socialAccounts.ts`), a
 * passkey's session Payload's own, made as its login makes one (`session.ts`), and the mail goes
 * through Payload's email transport (`accountEmail.ts`), as before the ports (#1890, #1891,
 * #1893, #1895). The admin's address is Payload's admin panel, which only data/ may read from the
 * adapter kit (rule L10).
 */
export const accountsAdapter: AccountsAdapter = {
  accounts: {
    sendResetLink: (email) => sendResetLink({ email }),

    setPasswordFromLink: (link) =>
      orRefusal(async () => {
        await setPasswordFromLink(link)
        return 'set' as const
      }, resetRefusal),

    signIn: (credentials) =>
      orRefusal(async () => {
        await startSession(credentials)
        return 'signed-in' as const
      }, signInRefusal),

    changeOwnPassword: (change) => orRefusal(() => setOwnPassword(change), passwordChangeRefusal),

    async signInStanding(account) {
      const found = await findAccountById(account)
      return found && { role: found.role, verified: found.verified, lockedUntil: found.lockedUntil }
    },
  },

  signUps: {
    createGuestAccount: (account) =>
      orRefusal(async () => {
        await createResidentAccount(account)
        return 'created' as const
      }, signUpRefusal),

    removeUnfinished: deleteFailedSignUp,

    resendConfirmationLink: resendVerification,

    findPendingConfirmation: findPendingVerification,

    wasConfirmedWith: wasVerifiedWithToken,

    setPasswordBeforeConfirming: (token, newPassword) =>
      orRefusal(() => setPasswordFromVerification(token, newPassword), confirmationRefusal),

    confirm: (token) =>
      orRefusal(async () => {
        await verifyAccountToken({ token })
        return 'confirmed' as const
      }, confirmationRefusal),

    rememberConfirmedLink: recordVerifiedToken,
  },

  sessions: {
    current: getCurrentUser,
    signInSession: getSignInSession,
    startFor: startSessionFor,
    end: endSession,
  },

  passkeys: {
    listFor: listPasskeys,
    countFor: countPasskeys,
    find: findPasskeyById,
    findByCredentialId: findPasskeyByCredentialId,
    userHandleFor: getOrCreateUserHandle,
    findUserHandle,
    recordUse: async (passkey, counter, now) =>
      (await recordPasskeyUse(passkey, counter, now)).counterRaised,
    save: async (passkey) => ((await savePasskey(passkey)).saved ? 'saved' : 'credential-taken'),
    removeOwn: deleteOwnPasskey,
  },

  challenges: {
    async issue({ purpose, challenge, account, now }) {
      const row = await createChallenge({ purpose, challenge, accountId: account, now })
      await saveChallengeCookie(row, now)
    },
    async takeForThisBrowser({ purpose, now }) {
      // The cookie first, cleared whatever it holds, then the row it names, once
      const row = await takeChallengeCookie(now)
      const taken = row === null ? null : await takeChallenge({ id: row, purpose, now })
      return taken && { challenge: taken.challenge, account: taken.accountId }
    },
  },

  ceremony: {
    makeRegistrationOptions,
    verifyNewPasskey,
    makeAuthenticationOptions,
    verifyPasskeyAnswer,
  },

  relyingParty: getPasskeyRelyingParty,

  providerLinks: { isLinked: hasLinkedSubject, unlink: unlinkSubject },

  emails: { send: ({ to, ...email }) => sendEmailToAccount(to, email) },

  adminPath: ADMIN_ROUTE,
}
