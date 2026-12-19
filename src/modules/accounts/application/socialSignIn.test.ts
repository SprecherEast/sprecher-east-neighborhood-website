import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { AccountId } from '../domain/ids'
import {
  ACCOUNTS,
  ADA,
  AGENT,
  GRACE,
  lockOut,
  signInAs,
  UNCONFIRMED,
} from '../testing/contract/fixtures'
import { GOOGLE, googleFlow, newGoogleSubject, SITE_ADDRESS } from '../testing/googleFixtures'
import {
  ASK_PASSWORD,
  googleProfile,
  linkEnded,
  missetReturnAddress,
  SIGNED_IN,
  signInRefused,
  socialSignInWorld,
  type SocialSignInWorld,
} from '../testing/socialSignInFakes'
import { finishSocialSignIn } from './socialSignIn'

// Finishing a sign-in with Google (#188, decision 0020) on the fakes, held to the storage port's
// contract (#1898): the account is the one the identity is linked to, or a new one the store makes
// for the address Google verified; an address an account already uses goes to the password step;
// never one from input. Starting one is in `socialSignIn.start.test.ts`. Each answers an outcome
// (#1904); `ui/socialSignInAddress.test.ts` pins where each sends the person.

let world: SocialSignInWorld
let ada: AccountId

// Each test is a different connection, so the limits count each on its own
let connection = 0
const nextIp = () => `10.0.0.${++connection}`
const callback = (profile?: Parameters<SocialSignInWorld['callback']>[1], ip = nextIp()) =>
  world.callback(ip, profile)
const signedIn = () => world.store.sessions.current()
/** Links a new Google identity to the account, and gives it. */
const linkNew = async (account: AccountId) => {
  const subject = newGoogleSubject()
  await world.store.providerLinks.link(account, GOOGLE, subject)
  return subject
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  world = socialSignInWorld([...ACCOUNTS, AGENT])
  ada = world.store.idOf(ADA.email)
})

describe('finishSocialSignIn: the answer’s checks', () => {
  it('refuses a callback this browser didn’t start, asking the provider nothing', async () => {
    const flow = googleFlow()
    const search = world.providers.answerFor(flow, googleProfile())
    expect(await world.finish(search, nextIp())).toEqual(signInRefused('failed'))
    expect(world.providers.checked).toEqual([])
  })

  it('refuses a flow another browser started, which stays that browser’s', async () => {
    const flow = googleFlow()
    await world.store.signInFlows.rememberInThisBrowser(flow, new Date())
    const search = world.providers.answerFor(flow, googleProfile())
    world.store.useBrowser('another')
    expect(await world.finish(search, nextIp())).toEqual(signInRefused('failed'))
    expect(await signedIn()).toBeNull()
    world.store.useBrowser('first')
    expect(await world.store.signInFlows.takeFromThisBrowser(new Date())).toEqual(flow)
  })

  it('checks the answer at the site’s own return address it is handed', async () => {
    await callback()
    expect(world.providers.checked[0]?.origin).toBe(SITE_ADDRESS)
    expect(world.providers.checked[0]?.pathname).toBe('/auth/google/callback')
  })

  it('logs a forged or replayed answer and shows only the fixed message', async () => {
    const flow = googleFlow()
    await world.store.signInFlows.rememberInThisBrowser(flow, new Date())
    const search = world.providers.answerFor(googleFlow(), googleProfile({ email: ADA.email }))
    expect(await world.finish(search, nextIp())).toEqual(signInRefused('failed'))
    expect(console.error).toHaveBeenCalledOnce()
    expect(await signedIn()).toBeNull()
  })

  it.each([
    ['a sign-in', null, signInRefused('failed')],
    ['a connect from the account page', 'ada', linkEnded('failed')],
  ] as const)(
    'fails %s, using up its flow, when the site’s address is set wrong (#1904)',
    async (_, linkTo, outcome) => {
      const flow = googleFlow(linkTo && ada)
      await world.store.signInFlows.rememberInThisBrowser(flow, new Date())
      const search = world.providers.answerFor(flow, googleProfile())
      const answer = missetReturnAddress(search)

      expect(
        await finishSocialSignIn(
          world.ports,
          () => new Date(),
          GOOGLE,
          answer,
          nextIp(),
          world.background,
        ),
      ).toEqual(outcome)
      expect(world.providers.checked).toEqual([])
      expect(await world.store.signInFlows.takeFromThisBrowser(new Date())).toBeNull()
      expect(console.error).toHaveBeenCalledWith('google sign-in failed on the server (TypeError)')
    },
  )

  it('uses a flow once: the same answer again finds no flow', async () => {
    const flow = googleFlow()
    await world.store.signInFlows.rememberInThisBrowser(flow, new Date())
    const search = world.providers.answerFor(flow, googleProfile())
    const again = () => world.finish(search, nextIp())
    expect(await again()).toEqual(SIGNED_IN)
    await world.store.sessions.end()
    expect(await again()).toEqual(signInRefused('failed'))
    expect(await signedIn()).toBeNull()
  })
})

describe('finishSocialSignIn: the sign-in rule', () => {
  it('signs a returning person in to the account their identity is linked to', async () => {
    const subject = await linkNew(ada)
    expect(await callback({ subject, email: ADA.email })).toEqual(SIGNED_IN)
    expect(await signedIn()).toMatchObject({ id: ada })
    expect(await world.store.pendingLinks.isOpenForThisBrowser(new Date())).toBe(false)
  })

  it('signs a returning identity in by its id, even when its email is another account’s', async () => {
    const subject = await linkNew(ada)
    expect(await callback({ subject, email: GRACE.email })).toEqual(SIGNED_IN)
    expect(await signedIn()).toMatchObject({ id: ada })
  })

  it('creates a confirmed guest linked to the identity for a new address, and signs them in', async () => {
    const profile = googleProfile()
    expect(await callback(profile)).toEqual(SIGNED_IN)
    const made = await world.store.findByEmail(profile.email ?? '')
    expect(made?.standing).toEqual({ role: 'guest', verified: true, lockedUntil: null })
    expect(await world.store.providerLinks.accountLinkedTo(GOOGLE, profile.subject)).toBe(
      made?.account,
    )
    expect(await signedIn()).toMatchObject({ id: made?.account, name: 'New Neighbor' })
  })

  it('asks for the password when an account already uses the address, and signs in nothing', async () => {
    const profile = googleProfile({ email: ADA.email })
    expect(await callback(profile)).toEqual(ASK_PASSWORD)
    expect(await world.store.pendingLinks.takeForThisBrowser(new Date())).toEqual({
      provider: GOOGLE,
      subject: profile.subject,
      email: ADA.email,
    })
    expect(await signedIn()).toBeNull()
    expect(await world.store.providerLinks.accountLinkedTo(GOOGLE, profile.subject)).toBeNull()
  })

  it('asks for the password whatever state the account is in, so the answer is the same', async () => {
    await lockOut(world.store, GRACE.email)
    for (const email of [UNCONFIRMED.email, AGENT.email, GRACE.email]) {
      expect(await callback({ email })).toEqual(ASK_PASSWORD)
    }
    expect(await signedIn()).toBeNull()
  })

  it('never asks for a password, or makes an account, for an email Google didn’t verify', async () => {
    expect(await callback({ email: ADA.email, emailVerified: false })).toEqual(
      signInRefused('failed'),
    )
    const profile = googleProfile({ emailVerified: false })
    expect(await callback(profile)).toEqual(signInRefused('failed'))
    expect(await world.store.pendingLinks.isOpenForThisBrowser(new Date())).toBe(false)
    expect(await world.store.findByEmail(profile.email ?? '')).toBeNull()
  })

  it('refuses an answer with no email, and a linked account that can’t be signed in to', async () => {
    expect(await callback({ email: null })).toEqual(signInRefused('no-email'))
    const subject = await linkNew(ada)
    await lockOut(world.store, ADA.email)
    expect(await callback({ subject, email: ADA.email })).toEqual(signInRefused('unavailable'))
    expect(await signedIn()).toBeNull()
  })

  it('fails closed when the linked account is gone before its standing is read', async () => {
    const subject = await linkNew(ada)
    vi.spyOn(world.store, 'signInStanding').mockResolvedValue(null)
    const byEmail = vi.spyOn(world.store, 'findByEmail')
    expect(await callback({ subject, email: ADA.email })).toEqual(signInRefused('failed'))
    expect(console.error).toHaveBeenCalledOnce()
    expect(byEmail).not.toHaveBeenCalled()
    expect(await signedIn()).toBeNull()
  })

  it('logs a store that fails to make the account, and shows only the fixed message', async () => {
    vi.spyOn(world.store, 'createConfirmedFromProvider').mockRejectedValue(new Error('taken'))
    expect(await callback()).toEqual(signInRefused('failed'))
    expect(console.error).toHaveBeenCalledOnce()
    expect(await signedIn()).toBeNull()
  })
})

describe('finishSocialSignIn: connecting from the account page', () => {
  it('hands a flow started from the account page to the link step, after the checks', async () => {
    const { sessions, useBrowser } = world.store
    const grace = await signInAs({ store: world.store, sessions, useBrowser }, 'first', GRACE)
    const profile = googleProfile({ email: GRACE.email })
    expect(await world.callback(nextIp(), profile, grace)).toEqual(linkEnded('linked'))
    expect(await world.store.providerLinks.accountLinkedTo(GOOGLE, profile.subject)).toBe(grace)
    await world.background.runAll()
    expect(world.emails.sent.map(({ to }) => to)).toEqual([GRACE.email])
  })

  it('sends a failed check of a link flow back to the account page, linking nothing', async () => {
    world.providers.failNext('finish')
    const profile = googleProfile()
    expect(await world.callback(nextIp(), profile, ada)).toEqual(linkEnded('failed'))
    expect(await world.store.providerLinks.accountLinkedTo(GOOGLE, profile.subject)).toBeNull()
  })
})
