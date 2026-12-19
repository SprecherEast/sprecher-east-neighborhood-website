// Server-only entry: who is signed in and what they may open, and the components pages and the
// layout render. It binds the Next.js adapter of the Background tasks port to the use cases that
// send work after the answer, the storage adapter to those that read the store, and the
// per-request memo to who is signed in (decision 0026 §3.2).
import 'server-only'

import type { Role } from '@/platform/lib'
import { nextBackgroundTasks, oncePerRequest } from '@/platform/service/next'

import type { AccountId } from './domain/ids'
import type { Sessions } from './domain/ports'
import type { SocialProvider } from './domain/socialSignIn'
import { accountsAdapter } from './data/adapter'
import { arePasskeysOn as passkeysOn } from './application/addPasskey'
import { getGoogleConnection as googleConnection } from './application/getGoogleConnection'
import { getVerificationLinkStatus as linkStatus } from './application/getVerificationLinkStatus'
import { getOwnPasskeys as ownPasskeys } from './application/removePasskey'
import * as access from './application/requireUser'
import * as socialSignIn from './application/socialSignIn'
import { admitToPage } from './ui/admitToPage'

export { hasPendingGoogleLink } from './application/connectGoogle'
export { getEnabledSocialProviders, startSocialSignIn } from './application/socialSignIn'

/**
 * Who is signed in for this request, or null: the adapter's sessions, asked once per request, so
 * a page, its metadata and the checks it makes share one answer.
 */
export const getCurrentUser = oncePerRequest(() => accountsAdapter.sessions.current())

/** The sessions as the page checks read them: this request's one answer. */
const sessions: Sessions = { ...accountsAdapter.sessions, current: getCurrentUser }

/** The signed-in user. A visitor is sent to the sign-in page instead. */
export const requireUser = async () => admitToPage(await access.requireUser(sessions))

/**
 * The signed-in user, if their role is one of `roles`. A visitor is sent to the sign-in page;
 * anyone signed in with another role gets the 404 page, so a page they may not use stays hidden.
 */
export const requireRole = async (...roles: [Role, ...Role[]]) =>
  admitToPage(await access.requireRole(sessions, ...roles))

/**
 * The account's passkeys for its page, read from the adapter's passkeys. The page passes its own
 * signed-in account (`requireUser`).
 */
export const getOwnPasskeys = (account: AccountId) => ownPasskeys(accountsAdapter.passkeys, account)

/**
 * What the account page's Google card shows, read from the adapter's provider links. The page
 * passes its own signed-in account (`requireUser`).
 */
export const getGoogleConnection = (account: AccountId) =>
  googleConnection(accountsAdapter.providerLinks, account)

/** Whether passkeys are on: the adapter's relying party, which is none while they are off. */
export const arePasskeysOn = () => passkeysOn(accountsAdapter)

/** Where a confirmation link stands when its page opens, read from the adapter's sign-ups. */
export const getVerificationLinkStatus = (value: unknown) =>
  linkStatus(accountsAdapter.signUps, value)

/** Finishes a provider sign-in; a note it sends goes out after the answer. */
export const finishSocialSignIn = (provider: SocialProvider, search: string, ip: string | null) =>
  socialSignIn.finishSocialSignIn(provider, search, ip, nextBackgroundTasks)

export { AccountMenu } from './ui/AccountMenu.client'
export { AccountOffer } from './ui/AccountOffer.client'
export { AccountProvider } from './ui/AccountProvider.client'
export { ConnectGoogle } from './ui/ConnectGoogle'
export { ConnectGoogleClosed } from './ui/ConnectGoogleClosed'
export { ConnectGoogleForm } from './ui/ConnectGoogleForm.client'
export { ChangePasswordForm } from './ui/ChangePasswordForm.client'
export { continuePage } from './ui/continuePage'
export { PasskeyOffer } from './ui/PasskeyOfferLoader.client'
export { PasskeysCard } from './ui/PasskeysCard'
export { ForgotPasswordForm } from './ui/ForgotPasswordForm.client'
export { ResetPasswordForm } from './ui/ResetPasswordForm.client'
export { SignInForm } from './ui/SignInForm.client'
export { SignUpForm } from './ui/SignUpForm.client'
export { SocialSignIn, SocialSignInMessage } from './ui/SocialSignIn'
export { VerifyAccount } from './ui/VerifyAccount.client'
