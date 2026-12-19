import type { SignInProviders } from '../domain/ports'
import type { SocialFlow } from '../domain/socialCookies'
import type { SocialProfile } from '../domain/socialSignIn'
import { GOOGLE_SIGN_IN_ADDRESS, googleFlow } from './googleFixtures'

/*
 * A scripted double of the sign-in providers port for the use-case tests (#1898). The port wraps
 * `openid-client`, not a store, so it has no contract suite: the library and
 * `data/oauthProviders.test.ts` are its proof. The double keeps the library's promise that
 * matters to the use cases: it answers a profile only for the answer the provider gave to that
 * very flow (its `state` and a code issued for it), on the callback address it is asked about, so
 * a test can't pass by checking a flow another browser started, a replayed code or a forged state.
 */

export type ScriptedSignInProviders = SignInProviders & {
  /** Every flow the double made, oldest first. */
  readonly flows: SocialFlow[]
  /** The callback addresses the answers were checked at, oldest first. */
  readonly checked: URL[]
  /**
   * The query string the provider sends back for `flow` after the person signed in as `profile`:
   * a code the double answers with that profile only for that flow, and only once.
   */
  answerFor(flow: SocialFlow, profile: Omit<SocialProfile, 'provider'>): string
  /** Makes the next call to `step` fail, as a provider that can't be reached does. */
  failNext(step: 'authorize' | 'finish'): void
}

/** A double whose authorization address is `authorizeAt` with the flow's checks added. */
export function scriptedSignInProviders(
  authorizeAt = GOOGLE_SIGN_IN_ADDRESS,
): ScriptedSignInProviders {
  const flows: SocialFlow[] = []
  const checked: URL[] = []
  // Each code the double issued, with the state it was issued for and the person it names
  const codes = new Map<string, { state: string; profile: Omit<SocialProfile, 'provider'> }>()
  const failing = new Set<'authorize' | 'finish'>()
  let issued = 0

  /** Whether the next call to `step` was told to fail, which it then no longer is. */
  const fails = (step: 'authorize' | 'finish') => failing.delete(step)

  return {
    flows,
    checked,

    newFlow(provider, linkTo) {
      const flow = googleFlow(linkTo, provider)
      flows.push(flow)
      return { ...flow }
    },

    async authorizationUrl(flow, redirectUri) {
      if (fails('authorize')) throw new Error('discovery failed')
      const url = new URL(authorizeAt)
      url.search = new URLSearchParams({ redirect_uri: redirectUri, state: flow.state }).toString()
      return url
    },

    async finishAuthorization(flow, callbackUrl) {
      checked.push(callbackUrl)
      if (fails('finish')) throw new Error('the provider did not answer')
      const code = callbackUrl.searchParams.get('code') ?? ''
      const answer = codes.get(code)
      codes.delete(code)
      // An `error` answer (the person pressed Cancel), a forged state or a code for another flow
      if (!answer || callbackUrl.searchParams.get('state') !== flow.state) {
        throw new Error('the answer failed its checks')
      }
      if (answer.state !== flow.state) throw new Error('the code was issued for another flow')
      return { provider: flow.provider, ...answer.profile }
    },

    answerFor(flow, profile) {
      const code = `code-${++issued}`
      codes.set(code, { state: flow.state, profile: { ...profile } })
      return `?${new URLSearchParams({ code, state: flow.state })}`
    },

    failNext(step) {
      failing.add(step)
    },
  }
}
