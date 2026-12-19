import type { BackgroundTasks } from '@/platform/lib'
import { logServerFailure } from '@/platform/service'

import type { LinkResult } from '../domain/googleLink'
import type { AccountId } from '../domain/ids'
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
  type RequestTimes,
} from './connectGoogle'
import { createRequestGuard, NO_ROBOT_CHECK } from './guardPublicRequest'

// Sign in with Google (#188, decision 0020), through the Accounts ports (#1898). The routes in
// src/app/(frontend)/auth/ call these two through `server.ts`, which reads the time and the
// settings, hands them in, and turns the outcome into the address the route redirects to
// (`ui/socialSignInAddress.ts`, #1904). Connecting Google to an existing account is in
// `connectGoogle.ts` (#1338): these two hand it the ports they're given.

/**
 * How a provider sign-in, or connecting Google from the account page, went, in the area's words:
 * on to the provider, signed in, the password step, a refused sign-in or how a connect ended.
 * Never a page address: `ui/socialSignInAddress.ts` turns each into one.
 */
export type SocialSignInOutcome =
  /** On to the provider's sign-in page, with the flow's checks kept in this browser */
  | { kind: 'to-provider'; url: URL }
  /** Signed in to the account the identity is linked to, or the one just made for it */
  | { kind: 'signed-in' }
  /** An account uses the address the provider verified: its password is asked for once */
  | { kind: 'ask-password'; provider: SocialProvider }
  /** No sign-in, for one fixed reason */
  | { kind: 'sign-in-refused'; failure: SocialSignInFailure }
  /** How a connect from the account page ended, a fixed code its Google card shows */
  | { kind: 'link-ended'; result: LinkResult }
  /** A connect from the account page that had nothing to start (see `LinkStartRefusal`) */
  | { kind: 'link-not-started' }

/**
 * What the composition root reads for the provider a sign-in starts with: whether its keys are
 * set, and how to build the address on this site the provider sends the person back to. The
 * address is built inside the sign-in's own failure handling, so a site address that is set
 * wrong ends as a failed sign-in, as any other start that goes wrong does.
 */
export type ProviderSettings = { on: boolean; returnAddress: () => URL }

const refused = (failure: SocialSignInFailure): SocialSignInOutcome => ({
  kind: 'sign-in-refused',
  failure,
})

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

/**
 * A failure of either kind of flow: a refused sign-in, or a connect from the account page that
 * ended (#1338).
 */
const failure = (link: boolean, failed: 'failed' | 'too-many'): SocialSignInOutcome =>
  link ? { kind: 'link-ended', result: failed } : refused(failed)

/**
 * Starts a sign-in: keeps its checks in this browser and answers `to-provider` with where to send
 * the person. A provider that is off (`settings.on`) or can't be reached is a fixed failure. With
 * `link` (a signed-in neighbor connecting Google from `/account`, #1338) the session must be a
 * recent sign-in, the flow is bound to its account, and failures are a connect that ended;
 * `fromAnotherSite` says the request began on another site, where the session isn't read. `now`
 * is the moment the composition root read for this request.
 */
export async function startSocialSignIn(
  ports: SocialSignInStartPorts,
  now: Date,
  provider: SocialProvider,
  settings: ProviderSettings,
  ip: string | null,
  { link = false, fromAnotherSite = false }: { link?: boolean; fromAnotherSite?: boolean } = {},
): Promise<SocialSignInOutcome> {
  if (!settings.on) return failure(link, 'failed')
  if (await signInGuard({ token: null, ip }, NO_ROBOT_CHECK, now)) return failure(link, 'too-many')
  try {
    let linkTo: AccountId | null = null
    if (link) {
      const begun = await beginGoogleLink(ports, provider, now, { fromAnotherSite })
      if (!begun.ok) {
        return begun.refused === 'not-started'
          ? { kind: 'link-not-started' }
          : { kind: 'link-ended', result: begun.refused }
      }
      linkTo = begun.accountId
    }
    const flow = ports.providers.newFlow(provider, linkTo)
    const url = await ports.providers.authorizationUrl(flow, settings.returnAddress().href)
    await ports.signInFlows.rememberInThisBrowser(flow, now)
    return { kind: 'to-provider', url }
  } catch (error) {
    logServerFailure(`${provider} sign-in start`, error)
    return failure(link, 'failed')
  }
}

/**
 * Finishes a sign-in from the provider's answer. `answer` builds the address on this site the
 * provider sent the person back to, query string and all, as the composition root hands it in; it
 * is built once the flow is used up, inside the failure handling, so one that can't be built fails
 * like any other bad answer. Checks it against the flow this browser started, then follows the
 * sign-in rule (`decideSocialSignIn`). Answers `signed-in`, the password step, a refused sign-in
 * with a fixed reason, or, for a connect from the account page, how it ended. A failure is logged
 * as the error's class name only (it comes from `openid-client` for a protocol failure), never
 * Google's text, and never shown. Connecting Google sends its note as a background task
 * (`background`), after the answer. `clock` is the composition root's: the checks use the time
 * read from it when the request starts, and each limit and the note the time when it comes.
 */
export async function finishSocialSignIn(
  ports: SocialSignInFinishPorts,
  clock: () => Date,
  provider: SocialProvider,
  answer: () => URL,
  ip: string | null,
  background: BackgroundTasks,
): Promise<SocialSignInOutcome> {
  const now = clock()
  // The flow is read and used up first so a refusal goes back to the page that started it; the
  // per-connection limit still comes before anything is sent to the provider
  const flow = await ports.signInFlows.takeFromThisBrowser(now)
  const link = typeof flow?.linkAccountId === 'number'
  if (await signInGuard({ token: null, ip }, NO_ROBOT_CHECK, clock())) {
    return failure(link, 'too-many')
  }
  // No flow, or one for another provider: this browser didn't start this sign-in
  if (!flow || flow.provider !== provider) return refused('failed')

  let profile: SocialProfile
  try {
    profile = await ports.providers.finishAuthorization(flow, answer())
  } catch (error) {
    // Includes the person pressing Cancel at the provider: an `error` answer fails the checks
    logServerFailure(`${provider} sign-in`, error)
    return failure(link, 'failed')
  }
  if (flow.linkAccountId !== null) {
    const result = await finishGoogleLink(
      ports,
      flow.linkAccountId,
      profile,
      { now, clock },
      background,
    )
    return { kind: 'link-ended', result }
  }

  try {
    return await signInWith(ports, profile, ip, { now, clock })
  } catch (error) {
    logServerFailure(`${provider} sign-in account`, error)
    return refused('failed')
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
  { now, clock }: RequestTimes,
): Promise<SocialSignInOutcome> {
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
      return { kind: 'signed-in' }
    case 'refuse':
      return refused(decision.failure)
    case 'ask-password':
      // Google proved the email, not the password: keep what it said here, tied to this
      // browser, and ask for the account's password once. Nothing is linked or signed in yet.
      if (!email) return refused('failed')
      await pendingLinks.openForThisBrowser({ provider, subject, email }, now)
      return { kind: 'ask-password', provider }
    case 'create-verified': {
      if (await newAccountGuard({ token: null, ip }, NO_ROBOT_CHECK, clock())) {
        return refused('too-many')
      }
      if (!email) throw new Error('No email to create an account with')
      const account = await accounts.createConfirmedFromProvider({ provider, subject, email, name })
      await sessions.startFor(account, { rememberMe: false })
      return { kind: 'signed-in' }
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
