import 'server-only'

import type { BackgroundTasks } from '@/platform/lib'
import { getServerSideURL } from '@/platform/lib/getURL'
import { logServerFailure } from '@/platform/service'

import { authorizationUrl, finishAuthorization, newSocialFlow } from '../data/oauthProviders'
import { startSessionFor } from '../data/session'
import {
  createVerifiedAccount,
  findAccountByEmail,
  findAccountBySubject,
  saveSocialFlow,
  takeSocialFlow,
} from '../data/socialAccounts'
import { createPendingLink, savePendingLinkCookie } from '../data/socialLinkRequests'
import { connectGooglePath } from '../domain/googleLink'
import { ACCOUNT_PATH, SIGN_IN_PATH } from '../domain/paths'
import { SIGN_UP_LIMITS, SOCIAL_SIGN_IN_LIMITS } from '../domain/requestLimits'
import {
  decideSocialSignIn,
  enabledProviders,
  providerKeys,
  SOCIAL_RESULT_PARAM,
  socialCallbackPath,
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

// Sign in with Google (#188, decision 0020). The routes in src/app/(frontend)/auth/
// call these two, and redirect wherever they answer. Connecting Google to an existing account is
// in `connectGoogle.ts` (#1338): these two hand it the ports `server.ts` gives them (#1896).

const toLogin = (result: SocialSignInFailure) => `${SIGN_IN_PATH}?${SOCIAL_RESULT_PARAM}=${result}`

// A new account from a provider counts against the same limits as an email sign-up: each one
// stores an account. No robot check: the provider's own sign-in
// stands in for it.
const signInGuard = createRequestGuard('Provider sign-in', SOCIAL_SIGN_IN_LIMITS)
const newAccountGuard = createRequestGuard('Provider sign-up', SIGN_UP_LIMITS)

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
 * `ports` are what starting that link reads.
 */
export async function startSocialSignIn(
  ports: GoogleLinkStartPorts,
  provider: SocialProvider,
  ip: string | null,
  { link = false, fromAnotherSite = false }: { link?: boolean; fromAnotherSite?: boolean } = {},
): Promise<string> {
  if (!providerKeys(provider, process.env)) return failureTo(link, 'failed')
  if (await signInGuard({ token: null, ip }, NO_ROBOT_CHECK)) return failureTo(link, 'too-many')
  try {
    const now = new Date()
    let linkAccountId: number | null = null
    if (link) {
      const begun = await beginGoogleLink(ports, provider, now, { fromAnotherSite })
      if (!begun.ok) return begun.to
      linkAccountId = begun.accountId
    }
    const flow = newSocialFlow(provider, linkAccountId)
    const url = await authorizationUrl(flow, redirectUri(provider))
    await saveSocialFlow(flow, now)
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
 * Connecting Google sends its note as a background task (`background`), after the answer, through
 * `ports`, which finishing that link asks.
 */
export async function finishSocialSignIn(
  ports: GoogleLinkFinishPorts,
  provider: SocialProvider,
  search: string,
  ip: string | null,
  background: BackgroundTasks,
): Promise<string> {
  const now = new Date()
  // The cookie is read and cleared first so a refusal goes back to the page that started the
  // flow; the per-connection limit still comes before anything is sent to the provider
  const flow = await takeSocialFlow(now)
  const link = typeof flow?.linkAccountId === 'number'
  if (await signInGuard({ token: null, ip }, NO_ROBOT_CHECK)) return failureTo(link, 'too-many')
  // No flow, or one for another provider: this browser didn't start this sign-in
  if (!flow || flow.provider !== provider) return toLogin('failed')

  let profile: SocialProfile
  try {
    const callbackUrl = new URL(`${socialCallbackPath(provider)}${search}`, getServerSideURL())
    profile = await finishAuthorization(flow, callbackUrl)
  } catch (error) {
    // Includes the person pressing Cancel at the provider: an `error` answer fails the checks
    logServerFailure(`${provider} sign-in`, error)
    return failureTo(link, 'failed')
  }
  if (flow.linkAccountId !== null) {
    return finishGoogleLink(ports, flow.linkAccountId, profile, now, background)
  }

  try {
    const bySubject = await findAccountBySubject(provider, profile.subject)
    const decision = decideSocialSignIn({
      profile,
      bySubject,
      // The email only matters for a person no Google id is linked to
      byEmail: !bySubject && profile.email ? await findAccountByEmail(profile.email) : null,
      now,
    })
    switch (decision.kind) {
      case 'sign-in':
        await startSessionFor(decision.accountId)
        return ACCOUNT_PATH
      case 'refuse':
        return toLogin(decision.failure)
      case 'ask-password': {
        // Google proved the email, not the password: keep what it said here, tied to this
        // browser, and ask for the account's password once. Nothing is linked or signed in yet.
        const email = profile.email
        if (!email) return toLogin('failed')
        await savePendingLinkCookie(await createPendingLink({ ...profile, email }, now), now)
        return connectGooglePath(provider)
      }
      case 'create-verified':
        if (await newAccountGuard({ token: null, ip }, NO_ROBOT_CHECK)) return toLogin('too-many')
        await startSessionFor(await createVerifiedAccount(profile))
        return ACCOUNT_PATH
    }
  } catch (error) {
    logServerFailure(`${provider} sign-in account`, error)
    return toLogin('failed')
  }
}

const redirectUri = (provider: SocialProvider) =>
  new URL(socialCallbackPath(provider), getServerSideURL()).href
