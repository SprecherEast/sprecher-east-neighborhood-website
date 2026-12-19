import type { BackgroundTasks } from '@/platform/lib'
import { getServerSideURL } from '@/platform/lib/getURL'
import { logServerFailure } from '@/platform/service'

import { connectGooglePath } from '../domain/googleLink'
import type { AccountId } from '../domain/ids'
import { ACCOUNT_PATH, SIGN_IN_PATH } from '../domain/paths'
import type {
  AccountStore,
  PendingLinks,
  Sessions,
  SignInFlows,
  SignInProviders,
} from '../domain/ports'
import { SIGN_UP_LIMITS, SOCIAL_SIGN_IN_LIMITS } from '../domain/requestLimits'
import {
  decideSocialSignIn,
  enabledProviders,
  providerKeys,
  SOCIAL_RESULT_PARAM,
  socialCallbackPath,
  type SocialAccount,
  type SocialProfile,
  type SocialProvider,
  type SocialSignInFailure,
} from '../domain/socialSignIn'
import {
  beginGoogleLink,
  finishGoogleLink,
  type GoogleLinkFinishPorts,
  type GoogleLinkStartPorts,
  toAccount,
} from './connectGoogle'
import { createRequestGuard, NO_ROBOT_CHECK } from './guardPublicRequest'

// Sign in with Google (#188, decision 0020), through the Accounts ports (#1898). The routes in
// src/app/(frontend)/auth/ call these two, and redirect wherever they answer. Connecting Google to
// an existing account is in `connectGoogle.ts` (#1338): these two hand it the ports they're given.

const toLogin = (result: SocialSignInFailure) => `${SIGN_IN_PATH}?${SOCIAL_RESULT_PARAM}=${result}`

// A new account from a provider counts against the same limits as an email sign-up: each one
// stores an account. No robot check: the provider's own sign-in
// stands in for it.
const signInGuard = createRequestGuard('Provider sign-in', SOCIAL_SIGN_IN_LIMITS)
const newAccountGuard = createRequestGuard('Provider sign-up', SIGN_UP_LIMITS)

/** What starting a sign-in uses: the provider, this browser's flows, and a link's start ports. */
export type SocialSignInStartPorts = GoogleLinkStartPorts & {
  providers: Pick<SignInProviders, 'newFlow' | 'authorizationUrl'>
  signInFlows: Pick<SignInFlows, 'rememberInThisBrowser'>
}

/**
 * What finishing one uses: the provider, this browser's flows, the store of accounts, the links,
 * the answers parked for the password step, signing this browser in, and a link's finish ports.
 */
export type SocialSignInFinishPorts = GoogleLinkFinishPorts & {
  providers: Pick<SignInProviders, 'finishAuthorization'>
  signInFlows: Pick<SignInFlows, 'takeFromThisBrowser'>
  accounts: Pick<AccountStore, 'signInStanding' | 'findByEmail' | 'createConfirmedFromProvider'>
  pendingLinks: Pick<PendingLinks, 'openForThisBrowser'>
  sessions: Pick<Sessions, 'startFor'>
}

/** The providers whose keys are set: the log-in and sign-up pages show a button for each. */
export function getEnabledSocialProviders(): SocialProvider[] {
  return enabledProviders(process.env)
}

/**
 * Where a failure goes: `/login` for a sign-in, the account page for a flow that connects Google
 * to the signed-in account (#1338).
 */
const failureTo = (link: boolean, failure: 'failed' | 'too-many') =>
  link ? toAccount(failure) : toLogin(failure)

/**
 * Starts a sign-in: keeps its checks in this browser and answers where to send the person.
 * Answers `/login` with a fixed message when the provider is off or can't be reached. With `link`
 * (a signed-in neighbor connecting Google from `/account`, #1338) the session must be a recent
 * sign-in, the flow is bound to its account, and failures go back to the account page;
 * `fromAnotherSite` says the request began on another site, where the session isn't read.
 */
export async function startSocialSignIn(
  ports: SocialSignInStartPorts,
  provider: SocialProvider,
  ip: string | null,
  { link = false, fromAnotherSite = false }: { link?: boolean; fromAnotherSite?: boolean } = {},
): Promise<string> {
  if (!providerKeys(provider, process.env)) return failureTo(link, 'failed')
  if (await signInGuard({ token: null, ip }, NO_ROBOT_CHECK)) return failureTo(link, 'too-many')
  try {
    const now = new Date()
    let linkTo: AccountId | null = null
    if (link) {
      const begun = await beginGoogleLink(ports, provider, now, { fromAnotherSite })
      if (!begun.ok) return begun.to
      linkTo = begun.accountId
    }
    const flow = ports.providers.newFlow(provider, linkTo)
    const url = await ports.providers.authorizationUrl(flow, redirectUri(provider))
    await ports.signInFlows.rememberInThisBrowser(flow, now)
    return url.href
  } catch (error) {
    logServerFailure(`${provider} sign-in start`, error)
    return failureTo(link, 'failed')
  }
}

/**
 * Finishes a sign-in from the provider's answer (`search`: the callback's query string). Checks
 * it against the flow this browser started, then follows the sign-in rule
 * (`decideSocialSignIn`). Answers where to send the person: their account when they're signed in,
 * otherwise `/login` with a fixed message. A failure is logged as the error's class name only (it
 * comes from `openid-client` for a protocol failure), never Google's text, and never shown.
 * Connecting Google sends its note as a background task (`background`), after the answer.
 */
export async function finishSocialSignIn(
  ports: SocialSignInFinishPorts,
  provider: SocialProvider,
  search: string,
  ip: string | null,
  background: BackgroundTasks,
): Promise<string> {
  const now = new Date()
  // The flow is read and used up first so a refusal goes back to the page that started it; the
  // per-connection limit still comes before anything is sent to the provider
  const flow = await ports.signInFlows.takeFromThisBrowser(now)
  const link = typeof flow?.linkAccountId === 'number'
  if (await signInGuard({ token: null, ip }, NO_ROBOT_CHECK)) return failureTo(link, 'too-many')
  // No flow, or one for another provider: this browser didn't start this sign-in
  if (!flow || flow.provider !== provider) return toLogin('failed')

  let profile: SocialProfile
  try {
    const callbackUrl = new URL(`${socialCallbackPath(provider)}${search}`, getServerSideURL())
    profile = await ports.providers.finishAuthorization(flow, callbackUrl)
  } catch (error) {
    // Includes the person pressing Cancel at the provider: an `error` answer fails the checks
    logServerFailure(`${provider} sign-in`, error)
    return failureTo(link, 'failed')
  }
  if (flow.linkAccountId !== null) {
    return finishGoogleLink(ports, flow.linkAccountId, profile, now, background)
  }

  try {
    return await signInWith(ports, profile, ip, now)
  } catch (error) {
    logServerFailure(`${provider} sign-in account`, error)
    return toLogin('failed')
  }
}

/**
 * The sign-in rule on a checked answer: the account is the one the identity is linked to, or a
 * new one the store makes for the address the provider verified, never one from input.
 */
async function signInWith(
  { accounts, providerLinks, pendingLinks, sessions }: SocialSignInFinishPorts,
  profile: SocialProfile,
  ip: string | null,
  now: Date,
): Promise<string> {
  const bySubject = await linkedAccount({ accounts, providerLinks }, profile)
  const found = !bySubject && profile.email ? await accounts.findByEmail(profile.email) : null
  const decision = decideSocialSignIn({
    profile,
    bySubject,
    // The email only matters for a person no identity is linked to
    byEmail: found && { id: found.account, ...found.standing },
    now,
  })
  const { provider, subject, email, name } = profile
  switch (decision.kind) {
    case 'sign-in':
      await sessions.startFor(decision.accountId, { rememberMe: false })
      return ACCOUNT_PATH
    case 'refuse':
      return toLogin(decision.failure)
    case 'ask-password':
      // Google proved the email, not the password: keep what it said here, tied to this
      // browser, and ask for the account's password once. Nothing is linked or signed in yet.
      if (!email) return toLogin('failed')
      await pendingLinks.openForThisBrowser({ provider, subject, email }, now)
      return connectGooglePath(provider)
    case 'create-verified': {
      if (await newAccountGuard({ token: null, ip }, NO_ROBOT_CHECK)) return toLogin('too-many')
      if (!email) throw new Error('No email to create an account with')
      const account = await accounts.createConfirmedFromProvider({ provider, subject, email, name })
      await sessions.startFor(account, { rememberMe: false })
      return ACCOUNT_PATH
    }
  }
}

/**
 * The account the provider's identity is linked to, with its standing, or `null` for none. An
 * account that is gone between the two reads is a failure, never a reason to read the email.
 */
async function linkedAccount(
  { accounts, providerLinks }: Pick<SocialSignInFinishPorts, 'accounts' | 'providerLinks'>,
  { provider, subject }: SocialProfile,
): Promise<SocialAccount | null> {
  const account = await providerLinks.accountLinkedTo(provider, subject)
  if (account === null) return null
  const standing = await accounts.signInStanding(account)
  if (!standing) throw new Error('The linked account is gone')
  return { id: account, ...standing }
}

const redirectUri = (provider: SocialProvider) =>
  new URL(socialCallbackPath(provider), getServerSideURL()).href
