import {
  queuedBackgroundTasks,
  type QueuedBackgroundTasks,
} from '@/platform/lib/testing/queuedBackgroundTasks'
import {
  recordingEmailSender,
  type RecordingEmailSender,
} from '@/platform/lib/testing/recordingEmailSender'

import {
  finishSocialSignIn,
  type ProviderSettings,
  type SocialSignInFinishPorts,
  type SocialSignInOutcome,
  type SocialSignInStartPorts,
} from '../application/socialSignIn'
import type { LinkResult } from '../domain/googleLink'
import type { AccountId } from '../domain/ids'
import type { SocialProfile, SocialSignInFailure } from '../domain/socialSignIn'
import { socialReturnAddress } from '../ui/socialSignInAddress'
import type { SeedAccount } from './accountStoreContract'
import { NEWCOMER } from './contract/fixtures'
import { GOOGLE, googleFlow, newGoogleSubject, SITE_ADDRESS } from './googleFixtures'
import { inMemoryAccountStore, type InMemoryAccountStore } from './inMemoryAccountStore'
import { scriptedSignInProviders, type ScriptedSignInProviders } from './scriptedSignInProviders'

/**
 * The world signing in with Google runs in on the fakes (#1898), for
 * `application/socialSignIn.test.ts` and `application/socialSignIn.start.test.ts`: the in-memory
 * store of accounts with its sessions, provider links, parked answers and this browser's flows,
 * the scripted provider, and mail sent after the answer. No module is mocked; the real library is
 * in `data/oauthProviders.test.ts`, and the real store's side in
 * `data/socialAccounts.payload.test.ts` and the contract run on Payload.
 */
export type SocialSignInWorld = {
  store: InMemoryAccountStore
  providers: ScriptedSignInProviders
  emails: RecordingEmailSender
  background: QueuedBackgroundTasks
  /** Every port both steps take, as `server.ts` binds them, on the fakes above. */
  ports: SocialSignInStartPorts & SocialSignInFinishPorts
  /**
   * Google's return to this browser from connection `ip` with the query string `search`, read on
   * the site's own return address, as `server.ts` hands it in, at the test's clock.
   */
  finish(search: string, ip: string): Promise<SocialSignInOutcome>
  /**
   * Google's return to this browser from connection `ip`: a flow this browser started (bound to
   * `linkTo` when given) and the answer Google gives for it about the person `profile` says.
   */
  callback(
    ip: string,
    profile?: Partial<SocialProfile>,
    linkTo?: AccountId,
  ): Promise<SocialSignInOutcome>
}

/** Google with its keys set, sending the person back to the site's own return address. */
export const GOOGLE_ON: ProviderSettings = {
  on: true,
  returnAddress: () => socialReturnAddress(GOOGLE, SITE_ADDRESS),
}

/** Google with no keys. */
export const GOOGLE_OFF: ProviderSettings = { ...GOOGLE_ON, on: false }

/**
 * The site's return address, with `search`, on a site address set without a scheme, as
 * `server.ts` hands it in: building it throws, as `new URL` does (#1904).
 */
export const missetReturnAddress =
  (search = ''): (() => URL) =>
  () =>
    socialReturnAddress(GOOGLE, 'example.org', search)

/** Google with its keys set, on a site address set without a scheme. */
export const GOOGLE_ON_MISSET_SITE: ProviderSettings = {
  on: true,
  returnAddress: missetReturnAddress(),
}

// The outcomes the tests expect, in the area's words (#1904); `ui/socialSignInAddress.test.ts`
// pins the address each one sends the person to.

/** Signed in. */
export const SIGNED_IN: SocialSignInOutcome = { kind: 'signed-in' }

/** The password step for Google. */
export const ASK_PASSWORD: SocialSignInOutcome = { kind: 'ask-password', provider: GOOGLE }

/** A sign-in refused for `failure`. */
export const signInRefused = (failure: SocialSignInFailure): SocialSignInOutcome => ({
  kind: 'sign-in-refused',
  failure,
})

/** A connect from the account page that ended with `result`. */
export const linkEnded = (result: LinkResult): SocialSignInOutcome => ({
  kind: 'link-ended',
  result,
})

/** What Google says about a person by default: a new identity, a newcomer's verified address. */
export const googleProfile = (over: Partial<SocialProfile> = {}): SocialProfile => ({
  provider: GOOGLE,
  subject: newGoogleSubject(),
  email: NEWCOMER.email,
  emailVerified: true,
  name: NEWCOMER.name,
  ...over,
})

/** A store holding `seed`, nobody signed in, with a fresh provider. */
export function socialSignInWorld(seed: SeedAccount[]): SocialSignInWorld {
  const store = inMemoryAccountStore(seed)
  const providers = scriptedSignInProviders()
  const emails = recordingEmailSender()
  const background = queuedBackgroundTasks()
  const { signInFlows, providerLinks, pendingLinks, sessions } = store
  const ports = {
    providers,
    signInFlows,
    accounts: store,
    providerLinks,
    pendingLinks,
    sessions,
    emails,
  }

  const finish = (search: string, ip: string) =>
    finishSocialSignIn(
      ports,
      () => new Date(),
      GOOGLE,
      () => socialReturnAddress(GOOGLE, SITE_ADDRESS, search),
      ip,
      background,
    )

  return {
    store,
    providers,
    emails,
    background,
    ports,
    finish,
    async callback(ip, profile = {}, linkTo) {
      // The flow as starting it keeps it here, without spending the start's limit
      const flow = googleFlow(linkTo ?? null)
      await signInFlows.rememberInThisBrowser(flow, new Date())
      return finish(providers.answerFor(flow, googleProfile(profile)), ip)
    },
  }
}
