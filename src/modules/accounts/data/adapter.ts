import type { Payload, PayloadRequest } from 'payload'

import type { WebRequest } from '@/platform/lib'
import { ADMIN_ROUTE } from '@/platform/lib/adminRoutes'

import type { AccountNames } from '../domain/accountReference'
import type { PasskeyStore } from '../domain/passkeyPorts'
import type {
  AccountHookStores,
  AccountHousekeeping,
  AccountsAdapter,
  AccountsRequestAdapter,
  ProviderLinks,
} from '../domain/ports'
import type { SignInStanding } from '../domain/socialSignIn'
import { emailOfAccount, sendEmailToAccount } from './accountEmail'
import { namesOfAccounts } from './accountNames'
import { accountNotes } from './accountNotes'
import { agentAccountsFor, findAgentUser, type StoredUser } from './agentAccounts'
import {
  confirmationRefusal,
  orRefusal,
  passwordChangeRefusal,
  resetRefusal,
  signInRefusal,
  signUpRefusal,
} from './failures'
import {
  addressesWithAccounts,
  deleteExpiredChallenges,
  deleteExpiredLinkRequests,
  forgetPasskeysOf,
  isAwaitingConfirmation,
  isFirstAccount,
} from './housekeeping'
import { linkEmails } from './linkEmails'
import { authorizationUrl, finishAuthorization, newSocialFlow } from './oauthProviders'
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
  isPasswordFor,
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
import {
  createVerifiedAccount,
  findAccountByEmail,
  findAccountById,
  findAccountBySubject,
  hasLinkedSubject,
  linkSubject,
  saveSocialFlow,
  takeSocialFlow,
  unlinkSubject,
} from './socialAccounts'
import {
  createPendingLink,
  isPendingLinkOpen,
  readPendingLinkCookie,
  savePendingLinkCookie,
  takePendingLink,
  takePendingLinkCookie,
} from './socialLinkRequests'
import {
  makeAuthenticationOptions,
  makeRegistrationOptions,
  verifyNewPasskey,
  verifyPasskeyAnswer,
} from './webauthn'

/** The part of a stored account the sign-in rule reads. */
const toStanding = ({ role, verified, lockedUntil }: SignInStanding): SignInStanding => ({
  role,
  verified,
  lockedUntil,
})

/** The passkeys: the stored rows' reads, insert, user handle, counter update and delete. */
const passkeys: PasskeyStore = {
  listFor: (account) => listPasskeys(account),
  countFor: countPasskeys,
  find: findPasskeyById,
  findByCredentialId: findPasskeyByCredentialId,
  userHandleFor: getOrCreateUserHandle,
  findUserHandle,
  recordUse: async (passkey, counter, now) =>
    (await recordPasskeyUse(passkey, counter, now)).counterRaised,
  save: async (passkey) => ((await savePasskey(passkey)).saved ? 'saved' : 'credential-taken'),
  removeOwn: deleteOwnPasskey,
}

/** The provider links: the account row's provider column, written in one conditional write. */
const providerLinks: ProviderLinks = {
  isLinked: (account, provider) => hasLinkedSubject(account, provider),
  accountLinkedTo: async (provider, subject) =>
    (await findAccountBySubject(provider, subject))?.id ?? null,
  link: linkSubject,
  unlink: unlinkSubject,
}

/** The notes, written here and mailed to an account's own address through Payload's transport. */
const notes = accountNotes({ send: ({ to, ...email }) => sendEmailToAccount(to, email) })

/** The two notes a CMS hook sends, mailed through the hook's own request's Payload (#1901). */
function hookNotesFor(req: PayloadRequest): AccountHookStores['notes'] {
  const { passkeyRemoved, passwordReset } = accountNotes({
    send: ({ to, ...email }) => sendEmailToAccount(to, email, req),
  })
  return { passkeyRemoved, passwordReset }
}

/**
 * The stores a CMS hook's notes run on, bound to the hook's own request as Contact forms' are
 * (#1881): every read and the mail go through `req.payload`, and the reads take `req`, so they
 * join its transaction (#1901). Fresh objects holding only the members the port names, so a note
 * can reach no write, even at runtime.
 */
const hookStoresFor = (req: PayloadRequest): AccountHookStores => ({
  accounts: { emailOf: (account) => emailOfAccount(account, req) },
  passkeys: { listFor: (account) => listPasskeys(account, req) },
  providerLinks: { isLinked: (account, provider) => hasLinkedSubject(account, provider, req) },
  notes: hookNotesFor(req),
})

/**
 * The account references other areas name accounts by (#1880), read inside the CMS's own request
 * (`accountNames.ts`): a fresh object holding only the port's one member.
 */
const namesFor = (req: PayloadRequest): AccountNames => ({
  namesOf: (ids) => namesOfAccounts(ids, req),
})

/**
 * The checks and clean-up the CMS hooks and retention tasks run (#1902), on the same terms as
 * `hookStoresFor`: every read and delete through the hook's own `req.payload`, taking `req`, so it
 * joins that request's transaction. A fresh object holding only the port's members.
 */
const housekeepingFor = (req: PayloadRequest): AccountHousekeeping => ({
  isFirstAccount: () => isFirstAccount(req),
  isAwaitingConfirmation: (email) => isAwaitingConfirmation(email, req),
  addressesWithAccounts: (emails) => addressesWithAccounts(emails, req),
  forgetPasskeysOf: (account) => forgetPasskeysOf(account, req),
  deleteExpiredChallenges: (now) => deleteExpiredChallenges(now, req),
  deleteExpiredLinkRequests: (now) => deleteExpiredLinkRequests(now, req),
})

/*
 * The Payload adapter, as the composition root binds it (decision 0026 §1.4 and §3.2, rule L12):
 * the one data/ file `actions.ts`, `server.ts` and `cms.ts` may import, exporting one value of the
 * port's `AccountsRequestAdapter` type and nothing else: the stores for the request it is given
 * (the kernel's Web request port, #1899), which every data/ file that reads the request or sets a
 * cookie takes as an argument, so none imports Next.js. Payload's auth does the work (hashing,
 * sessions, the lockout, reset tokens, 0026 §5); here its refusals become the port's outcomes
 * (`failures.ts`), and any other failure is thrown on for the use case to answer as a server error.
 * The passkeys are the stored rows' reads, insert, user handle, conditional counter update and
 * conditional delete (`passkeys.ts`), a challenge is its stored row and the signed cookie that ties
 * it to this browser, taken in that order (`passkeyChallenges.ts`, `passkeyChallengeCookie.ts`),
 * the ceremony is the WebAuthn library's wrapper (`webauthn.ts`), the relying party the server
 * setting (`passkeySettings.ts`), an owner's standing the account's stored row and its provider
 * links that row's provider column, read, written and cleared in one conditional write
 * (`socialAccounts.ts`), an account a provider makes Payload's own create with the collection's
 * guest rule (`createVerifiedAccount`), a parked Google answer its stored row and the signed cookie
 * that ties it to this browser, taken in that order (`socialLinkRequests.ts`), a started sign-in
 * its signed flow cookie (`socialAccounts.ts`; the parked answer's cookie is the same one, set
 * again), the providers' protocol `openid-client`'s wrapper (`oauthProviders.ts`), a password
 * checked by Payload's own login and a passkey's or a provider's session made as that login makes
 * one (`session.ts`), and the mail goes through Payload's email transport (`accountEmail.ts`), as
 * before the ports (#1890, #1891, #1893, #1895, #1896, #1898), each note written by the notes'
 * adapter from the message catalog (`accountNotes.ts`, #1982). The CMS hooks' notes read and mail
 * through the same data/ files, inside the hook's own request (`hookStoresFor`, #1901), and so do
 * the hooks' and retention tasks' checks and clean-up (`housekeepingFor`, `housekeeping.ts`,
 * #1902). Payload's reset and confirmation emails are written by `linkEmails.ts` (#2107). The
 * admin's address is Payload's admin panel, which only data/ may read from the adapter kit (rule
 * L10). No `server-only` guard here or in the data/ files this loads: `cms.ts` loads it for
 * `payload.config.ts`, which the Payload command line loads outside Next.js, and they reach the
 * site's Payload through `sitePayload.ts`, which imports the config only when first called.
 */
const storesFor = (web: WebRequest): AccountsAdapter => ({
  accounts: {
    sendResetLink: (email) => sendResetLink({ email }),

    setPasswordFromLink: (link) =>
      orRefusal(async () => {
        await setPasswordFromLink(link)
        return 'set' as const
      }, resetRefusal),

    signIn: (credentials) =>
      orRefusal(async () => {
        await startSession(web, credentials)
        return 'signed-in' as const
      }, signInRefusal),

    changeOwnPassword: (change) =>
      orRefusal(() => setOwnPassword(web, change), passwordChangeRefusal),

    async signInStanding(account) {
      const found = await findAccountById(account)
      return found && toStanding(found)
    },

    async findByEmail(email) {
      const found = await findAccountByEmail(email)
      return found && { account: found.id, standing: toStanding(found) }
    },

    isPasswordFor,

    createConfirmedFromProvider: createVerifiedAccount,

    emailOf: (account) => emailOfAccount(account),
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
    current: () => getCurrentUser(web),
    signInSession: () => getSignInSession(web),
    startFor: (account, options) => startSessionFor(web, account, options),
    end: () => endSession(web),
  },

  passkeys,

  challenges: {
    async issue({ purpose, challenge, account, now }) {
      const row = await createChallenge({ purpose, challenge, accountId: account, now })
      await saveChallengeCookie(web, row, now)
    },
    async takeForThisBrowser({ purpose, now }) {
      // The cookie first, cleared whatever it holds, then the row it names, once
      const row = await takeChallengeCookie(web, now)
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

  providerLinks,

  pendingLinks: {
    async openForThisBrowser(link, now) {
      await savePendingLinkCookie(web, await createPendingLink(link, now), now)
    },
    async isOpenForThisBrowser(now) {
      const id = await readPendingLinkCookie(web, now)
      return id !== null && (await isPendingLinkOpen(id, now))
    },
    async takeForThisBrowser(now) {
      // The cookie first, cleared whatever it holds, then the record it names, once
      const id = await takePendingLinkCookie(web, now)
      return id === null ? null : takePendingLink(id, now)
    },
  },

  providers: { newFlow: newSocialFlow, authorizationUrl, finishAuthorization },

  signInFlows: {
    rememberInThisBrowser: (flow, now) => saveSocialFlow(web, flow, now),
    takeFromThisBrowser: (now) => takeSocialFlow(web, now),
  },

  notes,

  agentAccounts: agentAccountsFor(),

  adminPath: ADMIN_ROUTE,
})

// One set of stores per request value: the entry files bind one (`nextWebRequest`), so every
// caller, and a test comparing what an action passed on, gets the same stores
const bound = new WeakMap<WebRequest, AccountsAdapter>()

export const accountsAdapter: AccountsRequestAdapter<PayloadRequest, Payload, StoredUser> = {
  on(web) {
    const stores = bound.get(web) ?? storesFor(web)
    bound.set(web, stores)
    return stores
  },
  namesFor,
  agentAccountsFor,
  agentUser: findAgentUser,
  hooksFor: hookStoresFor,
  housekeepingFor,
  linkEmails,
}
