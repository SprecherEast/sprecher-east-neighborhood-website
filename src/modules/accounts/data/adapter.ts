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
import { deleteOwnPasskey, findPasskeyById, listPasskeys } from './passkeys'
import { sendResetLink, setPasswordFromLink } from './passwordReset'
import {
  endSession,
  getCurrentUser,
  getSignInSession,
  setOwnPassword,
  startSession,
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

/*
 * The Payload adapter, as the composition root binds it (decision 0026 §1.4 and §3.2, rule L12):
 * the one data/ file `actions.ts` and `server.ts` may import, exporting one value of the port's
 * `AccountsAdapter` type and nothing else. Payload's auth does the work (hashing, sessions, the
 * lockout, reset tokens, 0026 §5); here its refusals become the port's outcomes (`failures.ts`),
 * and any other failure is thrown on for the use case to answer as a server error. The passkeys
 * are the stored rows' reads and conditional delete (`passkeys.ts`), and the mail goes through
 * Payload's email transport (`accountEmail.ts`), as before the port (#1890). The admin's address
 * is Payload's admin panel, which only data/ may read from the adapter kit (rule L10).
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

  sessions: { current: getCurrentUser, signInSession: getSignInSession, end: endSession },

  passkeys: { listFor: listPasskeys, find: findPasskeyById, removeOwn: deleteOwnPasskey },

  emails: { send: ({ to, ...email }) => sendEmailToAccount(to, email) },

  adminPath: ADMIN_ROUTE,
}
