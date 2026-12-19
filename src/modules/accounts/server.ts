// Server-only entry: who is signed in and what they may open, and the components pages and the
// layout render. It binds the Next.js adapter of the Background tasks port to the use cases that
// send work after the answer, the storage adapter, for the request Next.js is answering (the Web
// request port), to those that read the store, and the per-request memo to who is signed in
// (decision 0026 §3.2).
import 'server-only'

import type { Role } from '@/platform/lib'
import { nextBackgroundTasks, nextWebRequest, oncePerRequest } from '@/platform/service/next'

import type { AccountId } from './domain/ids'
import type { Sessions } from './domain/ports'
import type { SocialProvider } from './domain/socialSignIn'
import { accountsAdapter } from './data/adapter'
import { arePasskeysOn as passkeysOn } from './application/addPasskey'
import { hasPendingGoogleLink as pendingGoogleLink } from './application/connectGoogle'
import { getGoogleConnection as googleConnection } from './application/getGoogleConnection'
import { getVerificationLinkStatus as linkStatus } from './application/getVerificationLinkStatus'
import { getOwnPasskeys as ownPasskeys } from './application/removePasskey'
import * as access from './application/requireUser'
import * as socialSignIn from './application/socialSignIn'
import { admitToPage } from './ui/admitToPage'

export { getEnabledSocialProviders } from './application/socialSignIn'

/** The adapter's stores, for whichever request Next.js is answering when one is called. */
const adapter = accountsAdapter.on(nextWebRequest)

/**
 * Who is signed in for this request, or null: the adapter's sessions, asked once per request, so
 * a page, its metadata and the checks it makes share one answer.
 */
export const getCurrentUser = oncePerRequest(() => adapter.sessions.current())

/** The sessions as the page checks read them: this request's one answer. */
const sessions: Sessions = { ...adapter.sessions, current: getCurrentUser }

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
export const getOwnPasskeys = (account: AccountId) => ownPasskeys(adapter.passkeys, account)

/**
 * What the account page's Google card shows, read from the adapter's provider links. The page
 * passes its own signed-in account (`requireUser`).
 */
export const getGoogleConnection = (account: AccountId) =>
  googleConnection(adapter.providerLinks, account)

/** Whether passkeys are on: the adapter's relying party, which is none while they are off. */
export const arePasskeysOn = () => passkeysOn(adapter)

/** Where a confirmation link stands when its page opens, read from the adapter's sign-ups. */
export const getVerificationLinkStatus = (value: unknown) => linkStatus(adapter.signUps, value)

/**
 * Whether this browser holds Google's answer the password step can use, for its page, read from
 * the adapter's pending links.
 */
export const hasPendingGoogleLink = () => pendingGoogleLink(adapter.pendingLinks)

/**
 * Starts a provider sign-in through the adapter's providers and this browser's flows; connecting
 * Google from the account page also reads who is signed in and their links from the adapter.
 */
export const startSocialSignIn = (
  provider: SocialProvider,
  ip: string | null,
  options?: Parameters<typeof socialSignIn.startSocialSignIn>[3],
) => {
  const { providers, signInFlows, sessions, providerLinks } = adapter
  return socialSignIn.startSocialSignIn(
    { providers, signInFlows, sessions, providerLinks },
    provider,
    ip,
    options,
  )
}

/**
 * Finishes a provider sign-in through the adapter: its providers, this browser's flows, the store
 * of accounts, the links, the parked answers and the sessions. Connecting Google's note goes out
 * through the adapter's mail after the answer.
 */
export const finishSocialSignIn = (provider: SocialProvider, search: string, ip: string | null) => {
  const { providers, signInFlows, accounts, providerLinks, pendingLinks, sessions, emails } =
    adapter
  return socialSignIn.finishSocialSignIn(
    { providers, signInFlows, accounts, providerLinks, pendingLinks, sessions, emails },
    provider,
    search,
    ip,
    nextBackgroundTasks,
  )
}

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
