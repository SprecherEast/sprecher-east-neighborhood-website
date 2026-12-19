import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { AccountId } from '../domain/ids'
import { ACCOUNTS, ADA, signInAs } from '../testing/contract/fixtures'
import { GOOGLE, newGoogleSubject, switchGoogleOn } from '../testing/googleFixtures'
import { socialSignInWorld, type SocialSignInWorld } from '../testing/socialSignInFakes'
import { finishSocialSignIn, startSocialSignIn } from './socialSignIn'

// Starting a sign-in with Google (#188, decision 0020), and the limits on both steps, on the fakes
// (#1898): the checks are kept in this browser before the person goes to Google, a start from the
// account page is bound to the session's own account, and every limit counts per connection.

let world: SocialSignInWorld

const start = (ip: string, options?: { link?: boolean; fromAnotherSite?: boolean }) =>
  startSocialSignIn(world.ports, GOOGLE, ip, options)
const startLink = (ip: string) => start(ip, { link: true })
/** The flow this browser keeps, taken as Google's return would take it. */
const keptFlow = () => world.store.signInFlows.takeFromThisBrowser(new Date())
/** Ada, signed in in this browser just now. */
const signInAda = (): Promise<AccountId> => {
  const { sessions, useBrowser } = world.store
  return signInAs({ store: world.store, sessions, useBrowser }, 'first', ADA)
}

beforeEach(() => {
  switchGoogleOn()
  vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://sprechereast.com')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  world = socialSignInWorld(ACCOUNTS)
})

describe('startSocialSignIn', () => {
  it('keeps the checks in this browser and sends the person to the provider', async () => {
    const to = new URL(await start('10.1.1.1'))
    const [made] = world.providers.flows
    expect(to.origin + to.pathname).toBe('https://accounts.google.com/o/oauth2/auth')
    expect(to.searchParams.get('redirect_uri')).toBe(
      'https://sprechereast.com/auth/google/callback',
    )
    expect(to.searchParams.get('state')).toBe(made?.state)
    expect(await keptFlow()).toEqual({ ...made, linkAccountId: null })
  })

  it('stops one connection after 30 starts an hour, and answers the fixed message', async () => {
    const answers = []
    for (let i = 0; i < 31; i++) answers.push(await start('10.8.8.8'))
    expect(answers.slice(0, 30).every((to) => to.startsWith('https://accounts.google.com/'))).toBe(
      true,
    )
    expect(answers[30]).toBe('/login?social=too-many')
  })

  it('spends nothing shared by starts from many connections', async () => {
    const subject = newGoogleSubject()
    await world.store.providerLinks.link(world.store.idOf(ADA.email), GOOGLE, subject)
    // Each from its own connection: the limits count per connection, with no shared budget
    for (let i = 0; i < 700; i++) await start(`10.50.${i >> 8}.${i & 255}`)
    expect(await world.callback('10.60.0.1', { subject, email: ADA.email })).toBe('/account')
  })

  it('starts a link from the account page bound to the session’s account', async () => {
    const ada = await signInAda()
    expect(await startLink('10.2.2.2')).toMatch(/^https:\/\/accounts\.google\.com\//)
    expect(await keptFlow()).toMatchObject({ linkAccountId: ada })
  })

  it('reads no session for a link start from another site, and starts nothing', async () => {
    await signInAda()
    expect(await start('10.2.2.6', { link: true, fromAnotherSite: true })).toBe('/account')
    expect(world.providers.flows).toEqual([])
    expect(await keptFlow()).toBeNull()
  })

  it('sends a link start that is refused back to the account page, starting nothing', async () => {
    expect(await startLink('10.2.2.3')).toBe('/account?social=sign-in-again')
    expect(world.providers.flows).toEqual([])
    expect(await keptFlow()).toBeNull()
  })

  it('answers the account page, not the log-in page, when a link can’t start', async () => {
    await signInAda()
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '')
    expect(await startLink('10.2.2.4')).toBe('/account?social=failed')
  })

  it('never starts a plain sign-in bound to an account, even for one signed in here', async () => {
    await signInAda()
    await start('10.2.2.5')
    expect(await keptFlow()).toMatchObject({ linkAccountId: null })
  })

  it('answers the log-in page when the provider is off or can’t be reached', async () => {
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '')
    expect(await start('10.1.1.1')).toBe('/login?social=failed')
    switchGoogleOn()
    world.providers.failNext('authorize')
    expect(await start('10.1.1.1')).toBe('/login?social=failed')
    expect(await keptFlow()).toBeNull()
  })
})

describe('the limits on Google’s return', () => {
  it('stops one connection’s callbacks past the limit, before any call to the provider', async () => {
    for (let i = 0; i < 30; i++) await world.callback('10.7.7.7', { email: ADA.email })
    const asked = world.providers.checked.length
    expect(await world.callback('10.7.7.7')).toBe('/login?social=too-many')
    expect(world.providers.checked).toHaveLength(asked)
  })

  it('sends a link flow stopped by the limit back to the account page, with no call to the provider', async () => {
    const ada = world.store.idOf(ADA.email)
    for (let i = 0; i < 30; i++) await world.callback('10.7.7.8', {}, ada)
    const asked = world.providers.checked.length
    expect(await world.callback('10.7.7.8', {}, ada)).toBe('/account?social=too-many')
    expect(world.providers.checked).toHaveLength(asked)
  })

  it('spends nothing shared by callbacks that carry no flow', async () => {
    // Callbacks with no flow cost nothing outbound, and there is no shared budget to use up
    for (let i = 0; i < 700; i++) {
      const ip = `10.70.${i >> 8}.${i & 255}`
      await finishSocialSignIn(world.ports, GOOGLE, '?code=c&state=s', ip, world.background)
    }
    expect(await world.callback('10.71.0.1')).toBe('/account')
  })

  it('stops new accounts from one connection past the sign-up limit', async () => {
    const answers = []
    for (let i = 0; i < 6; i++) {
      answers.push(await world.callback('10.9.9.9', { email: `new-${i}@example.com` }))
    }
    expect(answers.slice(0, 5)).toEqual(Array(5).fill('/account'))
    expect(answers[5]).toBe('/login?social=too-many')
    expect(await world.store.findByEmail('new-5@example.com')).toBeNull()
  })
})
