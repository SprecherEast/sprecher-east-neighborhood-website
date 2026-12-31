import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { AccountId } from '../domain/ids'
import { ACCOUNTS, ADA, signInAs } from '../testing/contract/fixtures'
import {
  GOOGLE,
  GOOGLE_SIGN_IN_ADDRESS,
  newGoogleSubject,
  SITE_ADDRESS,
} from '../testing/googleFixtures'
import {
  GOOGLE_OFF,
  GOOGLE_ON,
  GOOGLE_ON_MISSET_SITE,
  linkEnded,
  SIGNED_IN,
  signInRefused,
  socialSignInWorld,
  type SocialSignInWorld,
} from '../testing/socialSignInFakes'
import { type ProviderSettings, type SocialSignInOutcome, startSocialSignIn } from './socialSignIn'

// Starting a sign-in with Google (#188, decision 0020), and the limits on both steps, on the fakes
// (#1898): the checks are kept in this browser before the person goes to Google, a start from the
// account page is bound to the session's own account, and every limit counts per connection.
// Each answers an outcome (#1904); `ui/socialSignInAddress.test.ts` pins where each sends the
// person.

let world: SocialSignInWorld

const start = (
  ip: string,
  options?: { link?: boolean; fromAnotherSite?: boolean },
  settings: ProviderSettings = GOOGLE_ON,
) => startSocialSignIn(world.ports, new Date(), GOOGLE, settings, ip, options)
const startLink = (ip: string, settings?: ProviderSettings) => start(ip, { link: true }, settings)
/** Where an outcome sends the person on to the provider, or null for any other outcome. */
const providerPage = (outcome: SocialSignInOutcome): URL | null =>
  outcome.kind === 'to-provider' ? outcome.url : null
/** Whether an outcome goes on to the provider's sign-in page. */
const toProvider = (outcome: SocialSignInOutcome) =>
  providerPage(outcome)?.href.startsWith(GOOGLE_SIGN_IN_ADDRESS) ?? false
/** The flow this browser keeps, taken as Google's return would take it. */
const keptFlow = () => world.store.signInFlows.takeFromThisBrowser(new Date())
/** Ada, signed in in this browser just now. */
const signInAda = (): Promise<AccountId> => {
  const { sessions, useBrowser } = world.store
  return signInAs({ store: world.store, sessions, useBrowser }, 'first', ADA)
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  world = socialSignInWorld(ACCOUNTS)
})

describe('startSocialSignIn', () => {
  it('keeps the checks in this browser and sends the person to the provider', async () => {
    const to = providerPage(await start('10.1.1.1'))
    const [made] = world.providers.flows
    expect(to && to.origin + to.pathname).toBe(GOOGLE_SIGN_IN_ADDRESS)
    expect(to?.searchParams.get('redirect_uri')).toBe(`${SITE_ADDRESS}/auth/google/callback`)
    expect(to?.searchParams.get('state')).toBe(made?.state)
    expect(await keptFlow()).toEqual({ ...made, linkAccountId: null })
  })

  it('stops one connection after 30 starts an hour, and answers the fixed message', async () => {
    const answers = []
    for (let i = 0; i < 31; i++) answers.push(await start('10.8.8.8'))
    expect(answers.slice(0, 30).every(toProvider)).toBe(true)
    expect(answers[30]).toEqual(signInRefused('too-many'))
  })

  it('spends nothing shared by starts from many connections', async () => {
    const subject = newGoogleSubject()
    await world.store.providerLinks.link(world.store.idOf(ADA.email), GOOGLE, subject)
    // Each from its own connection: the limits count per connection, with no shared budget
    for (let i = 0; i < 700; i++) await start(`10.50.${i >> 8}.${i & 255}`)
    expect(await world.callback('10.60.0.1', { subject, email: ADA.email })).toEqual(SIGNED_IN)
  })

  it('starts a link from the account page bound to the session’s account', async () => {
    const ada = await signInAda()
    expect(toProvider(await startLink('10.2.2.2'))).toBe(true)
    expect(await keptFlow()).toMatchObject({ linkAccountId: ada })
  })

  it('reads no session for a link start from another site, and starts nothing', async () => {
    await signInAda()
    expect(await start('10.2.2.6', { link: true, fromAnotherSite: true })).toEqual({
      kind: 'link-not-started',
    })
    expect(world.providers.flows).toEqual([])
    expect(await keptFlow()).toBeNull()
  })

  it('sends a link start that is refused back to the account page, starting nothing', async () => {
    expect(await startLink('10.2.2.3')).toEqual(linkEnded('sign-in-again'))
    expect(world.providers.flows).toEqual([])
    expect(await keptFlow()).toBeNull()
  })

  it('answers a connect that ended, not a refused sign-in, when a link can’t start', async () => {
    await signInAda()
    expect(await startLink('10.2.2.4', GOOGLE_OFF)).toEqual(linkEnded('failed'))
  })

  it('has nothing to start for an account that already has Google', async () => {
    const ada = await signInAda()
    await world.store.providerLinks.link(ada, GOOGLE, newGoogleSubject())
    expect(await startLink('10.2.2.7')).toEqual({ kind: 'link-not-started' })
    expect(world.providers.flows).toEqual([])
  })

  it('never starts a plain sign-in bound to an account, even for one signed in here', async () => {
    await signInAda()
    await start('10.2.2.5')
    expect(await keptFlow()).toMatchObject({ linkAccountId: null })
  })

  it('fails the start, logging it, when the site’s address is set wrong (#1904)', async () => {
    expect(await start('10.1.1.2', {}, GOOGLE_ON_MISSET_SITE)).toEqual(signInRefused('failed'))
    await signInAda()
    expect(await startLink('10.1.1.3', GOOGLE_ON_MISSET_SITE)).toEqual(linkEnded('failed'))
    expect(await keptFlow()).toBeNull()
    expect(console.error).toHaveBeenCalledWith(
      'google sign-in start failed on the server (TypeError)',
    )
  })

  it('refuses the sign-in when the provider is off or can’t be reached', async () => {
    expect(await start('10.1.1.1', {}, GOOGLE_OFF)).toEqual(signInRefused('failed'))
    expect(world.providers.flows).toEqual([])
    world.providers.failNext('authorize')
    expect(await start('10.1.1.1')).toEqual(signInRefused('failed'))
    expect(await keptFlow()).toBeNull()
  })
})

describe('the limits on Google’s return', () => {
  it('stops one connection’s callbacks past the limit, before any call to the provider', async () => {
    for (let i = 0; i < 30; i++) await world.callback('10.7.7.7', { email: ADA.email })
    const asked = world.providers.checked.length
    expect(await world.callback('10.7.7.7')).toEqual(signInRefused('too-many'))
    expect(world.providers.checked).toHaveLength(asked)
  })

  it('sends a link flow stopped by the limit back to the account page, with no call to the provider', async () => {
    const ada = world.store.idOf(ADA.email)
    for (let i = 0; i < 30; i++) await world.callback('10.7.7.8', {}, ada)
    const asked = world.providers.checked.length
    expect(await world.callback('10.7.7.8', {}, ada)).toEqual(linkEnded('too-many'))
    expect(world.providers.checked).toHaveLength(asked)
  })

  it('spends nothing shared by callbacks that carry no flow', async () => {
    // Callbacks with no flow cost nothing outbound, and there is no shared budget to use up
    for (let i = 0; i < 700; i++) {
      const ip = `10.70.${i >> 8}.${i & 255}`
      await world.finish('?code=c&state=s', ip)
    }
    expect(await world.callback('10.71.0.1')).toEqual(SIGNED_IN)
  })

  it('stops new accounts from one connection past the sign-up limit', async () => {
    const answers = []
    for (let i = 0; i < 6; i++) {
      answers.push(await world.callback('10.9.9.9', { email: `new-${i}@example.com` }))
    }
    expect(answers.slice(0, 5)).toEqual(Array(5).fill(SIGNED_IN))
    expect(answers[5]).toEqual(signInRefused('too-many'))
    expect(await world.store.findByEmail('new-5@example.com')).toBeNull()
  })
})
