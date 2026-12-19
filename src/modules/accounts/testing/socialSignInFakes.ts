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
  type SocialSignInFinishPorts,
  type SocialSignInStartPorts,
} from '../application/socialSignIn'
import type { AccountId } from '../domain/ids'
import type { SocialProfile } from '../domain/socialSignIn'
import type { SeedAccount } from './accountStoreContract'
import { NEWCOMER } from './contract/fixtures'
import { GOOGLE, googleFlow, newGoogleSubject } from './googleFixtures'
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
   * Google's return to this browser from connection `ip`: a flow this browser started (bound to
   * `linkTo` when given) and the answer Google gives for it about the person `profile` says.
   */
  callback(ip: string, profile?: Partial<SocialProfile>, linkTo?: AccountId): Promise<string>
}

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

  return {
    store,
    providers,
    emails,
    background,
    ports,
    async callback(ip, profile = {}, linkTo) {
      // The flow as starting it keeps it here, without spending the start's limit
      const flow = googleFlow(linkTo ?? null)
      await signInFlows.rememberInThisBrowser(flow, new Date())
      const search = providers.answerFor(flow, googleProfile(profile))
      return finishSocialSignIn(ports, GOOGLE, search, ip, background)
    },
  }
}
