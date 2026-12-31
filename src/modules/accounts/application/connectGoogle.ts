import type { BackgroundTasks } from '@/platform/lib'
import { logServerFailure, runUseCase } from '@/platform/service'

import {
  decideFinishLink,
  decideStartLink,
  type ConnectGoogleFailure,
  type ConnectGoogleValues,
  type LinkResult,
} from '../domain/googleLink'
import type { AccountId } from '../domain/ids'
import type {
  AccountNotes,
  AccountStore,
  PendingLinks,
  ProviderLinks,
  Sessions,
} from '../domain/ports'
import { SOCIAL_SIGN_IN_LIMITS } from '../domain/requestLimits'
import type { ActionResult } from '../domain/types'
import { canSignInTo, type SocialProfile, type SocialProvider } from '../domain/socialSignIn'
import { createRequestGuard, NO_ROBOT_CHECK } from './guardPublicRequest'

// Connecting Google to an account that already has an email and password (#1338, decision 0020),
// the two ways in, through the Accounts ports (#1896). Both end in the provider links' `link`,
// which writes the link only while the account has none and no account holds the identity.
// Nothing is linked by an email alone, and Google without the password never signs in to the
// existing account. Each answers in the area's words, never a page address, and takes the moment
// the composition root read for the request (#1904).

// The password step counts per connection, like every other step of a provider sign-in
const passwordGuard = createRequestGuard('Google connect', SOCIAL_SIGN_IN_LIMITS)

const FAILED = { ok: false, failure: 'failed' } as const

/** The one note connecting Google sends, to the account's own address. */
type GoogleConnectedNote = Pick<AccountNotes, 'googleConnected'>

/** What starting a link from the account page reads: who is signed in here, and their links. */
export type GoogleLinkStartPorts = {
  sessions: Pick<Sessions, 'signInSession'>
  providerLinks: Pick<ProviderLinks, 'isLinked'>
}

/** What finishing it asks: who is signed in here, the links, and the note. */
export type GoogleLinkFinishPorts = {
  sessions: Pick<Sessions, 'signInSession'>
  providerLinks: Pick<ProviderLinks, 'accountLinkedTo' | 'link'>
  notes: GoogleConnectedNote
}

/**
 * What the password step asks: this browser's parked answer, the account that uses its address
 * and its password, the links, signing this browser in, and the note.
 */
export type GoogleConnectPorts = {
  pendingLinks: Pick<PendingLinks, 'takeForThisBrowser'>
  accounts: Pick<AccountStore, 'findByEmail' | 'isPasswordFor'>
  providerLinks: Pick<ProviderLinks, 'accountLinkedTo' | 'link'>
  sessions: Pick<Sessions, 'startFor'>
  notes: GoogleConnectedNote
}

/**
 * Why a link from the account page didn't start: the sign-in isn't recent (`sign-in-again`), or
 * there is nothing to start (`not-started`: the account already has Google, or the start came
 * from another site), which sends the person back to the account page, where the button is.
 */
export type LinkStartRefusal = 'sign-in-again' | 'not-started'

/**
 * Starting a link from the account page: the session must be a recent sign-in, and an account
 * that already has Google has nothing to connect. Answers the account the flow is bound to, or
 * why it didn't start. A start from a link on another site reads no session (from Payload 3.94
 * the cookie would count there, so any site's link could start a connect for a neighbor who
 * signed in recently): it starts nothing.
 */
export async function beginGoogleLink(
  { sessions, providerLinks }: GoogleLinkStartPorts,
  provider: SocialProvider,
  now: Date,
  { fromAnotherSite = false }: { fromAnotherSite?: boolean } = {},
): Promise<{ ok: true; accountId: AccountId } | { ok: false; refused: LinkStartRefusal }> {
  if (fromAnotherSite) return { ok: false, refused: 'not-started' }
  const session = await sessions.signInSession()
  const decision = decideStartLink({
    accountId: session?.accountId ?? null,
    signedInAt: session?.signedInAt ?? null,
    now,
  })
  if (!decision.ok || !session) return { ok: false, refused: 'sign-in-again' }
  if (await providerLinks.isLinked(session.accountId, provider)) {
    return { ok: false, refused: 'not-started' }
  }
  return { ok: true, accountId: session.accountId }
}

/**
 * The times a provider flow uses (#1904): `now`, the moment the composition root read for the
 * request, which its checks use, and the composition root's `clock`, for what happens later (a
 * limit counted, a note sent), read at that moment.
 */
export type RequestTimes = { now: Date; clock: () => Date }

/**
 * Finishing a link from the account page, once Google's answer is checked. The account is the
 * session's, never the flow's alone: the flow's account must match it, the sign-in must still be
 * recent, and the Google identity must be on no account. Answers how the connect ended, which the
 * account page's Google card shows: a fixed code, never Google's text.
 */
export async function finishGoogleLink(
  { sessions, providerLinks, notes }: GoogleLinkFinishPorts,
  flowAccountId: AccountId,
  profile: SocialProfile,
  { now, clock }: RequestTimes,
  background: BackgroundTasks,
): Promise<LinkResult> {
  try {
    const session = await sessions.signInSession()
    const decision = decideFinishLink({
      flowAccountId,
      session: session && { accountId: session.accountId, signedInAt: session.signedInAt },
      linkedAccountId: await providerLinks.accountLinkedTo(profile.provider, profile.subject),
      emailVerified: profile.emailVerified,
      now,
    })
    if (decision.kind === 'refuse' || !session)
      return decision.kind === 'refuse' ? decision.result : 'failed'
    if (!(await providerLinks.link(session.accountId, profile.provider, profile.subject))) {
      return 'failed'
    }
    notifyConnected(notes, session.email, clock(), background)
    return 'linked'
  } catch (error) {
    logServerFailure(`${profile.provider} connect`, error)
    return 'failed'
  }
}

/**
 * Whether this browser still holds a pending link the password step can use at `now`, for its
 * page.
 */
export async function hasPendingGoogleLink(
  pendingLinks: Pick<PendingLinks, 'isOpenForThisBrowser'>,
  now: Date,
): Promise<boolean> {
  return pendingLinks.isOpenForThisBrowser(now)
}

/**
 * The password step at sign-in: connects Google to the account whose email Google verified, once
 * its password checks out, and signs the person in. Order matters:
 *  1. The per-connection limit, before anything is read.
 *  2. This browser's parked answer is taken once, whatever else is wrong, so a wrong password or
 *     a copy of the browser's cookie uses it up and Google has to be asked again.
 *  3. The password is checked as the sign-in form checks it (`isPasswordFor`): a wrong one counts
 *     towards the lockout (#140), and a locked or unverified account is refused. Then the
 *     account's standing must allow a sign-in (`canSignInTo`: not locked, verified, no agent).
 *  4. The link is written only while the account has none and the Google identity is on no
 *     other account; only then the session starts.
 * Every refusal is one `failed`, so no answer says which check refused or whether an account
 * exists. The account is read from the record's verified email, never from input. `clock` is the
 * composition root's: the limit reads it first, every other check uses the time read from it
 * after, and the note the time read when it is sent.
 */
export function connectGoogleWithPassword(
  ports: GoogleConnectPorts,
  clock: () => Date,
  { password }: ConnectGoogleValues,
  ip: string | null,
  background: BackgroundTasks,
): Promise<ActionResult<ConnectGoogleFailure>> {
  return runUseCase<ActionResult<ConnectGoogleFailure>>(
    'Google connect',
    () => connect(ports, clock, password, ip, background),
    FAILED,
  )
}

async function connect(
  { pendingLinks, accounts, providerLinks, sessions, notes }: GoogleConnectPorts,
  clock: () => Date,
  password: string,
  ip: string | null,
  background: BackgroundTasks,
): Promise<ActionResult<ConnectGoogleFailure>> {
  if (await passwordGuard({ token: null, ip }, NO_ROBOT_CHECK, clock())) {
    return { ok: false, failure: 'too-many' }
  }
  const now = clock()
  const pending = await pendingLinks.takeForThisBrowser(now)
  if (!pending) return FAILED

  if (!(await accounts.isPasswordFor(pending.email, password))) return FAILED
  const found = await accounts.findByEmail(pending.email)
  if (!found || !canSignInTo(found.standing, now)) return FAILED
  if ((await providerLinks.accountLinkedTo(pending.provider, pending.subject)) !== null) {
    return FAILED
  }
  if (!(await providerLinks.link(found.account, pending.provider, pending.subject))) return FAILED

  await sessions.startFor(found.account, { rememberMe: false })
  notifyConnected(notes, pending.email, clock(), background)
  return { ok: true }
}

/**
 * The note to the account's address, with the time `at`, after the link is stored, as a background
 * task once the answer has gone out: a failed send is only logged.
 */
function notifyConnected(
  notes: GoogleConnectedNote,
  to: string,
  at: Date,
  background: BackgroundTasks,
): void {
  background.run('Google connected note', () => notes.googleConnected({ to, at }))
}
