// Server-only entry: who is signed in and what they may open, and the components pages and the
// layout render. It binds the Next.js adapter of the Background tasks port to the use cases that
// send work after the answer (decision 0026 §3.2).
import 'server-only'

import { nextBackgroundTasks } from '@/platform/service/next'

import type { SocialProvider } from './domain/socialSignIn'
import * as socialSignIn from './application/socialSignIn'

export { getCurrentUser } from './data/session'
export { arePasskeysOn } from './application/addPasskey'
export { getGoogleConnection, hasPendingGoogleLink } from './application/connectGoogle'
export { getOwnPasskeys } from './application/removePasskey'
export { getVerificationLinkStatus } from './application/getVerificationLinkStatus'
export { requireRole, requireUser } from './application/requireUser'
export { getEnabledSocialProviders, startSocialSignIn } from './application/socialSignIn'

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
