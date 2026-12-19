import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  queuedBackgroundTasks,
  type QueuedBackgroundTasks,
} from '@/platform/lib/testing/queuedBackgroundTasks'
import {
  recordingEmailSender,
  type RecordingEmailSender,
} from '@/platform/lib/testing/recordingEmailSender'

import { toGoogleConnectedEmail } from '../domain/googleConnectedEmail'
import { PENDING_LINK_TTL_MS } from '../domain/googleLink'
import type { AccountId } from '../domain/ids'
import type { PendingLink } from '../domain/ports'
import {
  ACCOUNTS,
  ADA,
  AGENT,
  GRACE,
  lockOut,
  NOBODY,
  UNCONFIRMED,
  WRONG_PASSWORD,
} from '../testing/contract/fixtures'
import { GOOGLE, GOOGLE_NOW, googleAnswerFor, newGoogleSubject } from '../testing/googleFixtures'
import { inMemoryAccountStore, type InMemoryAccountStore } from '../testing/inMemoryAccountStore'
import { connectGoogleWithPassword, type GoogleConnectPorts } from './connectGoogle'

// The password step at sign-in (#1338, decision 0020) on the in-memory store, held to the storage
// port's contract (#1896): Google's answer for Ada's address is parked in this browser, where
// nobody is signed in, and Ada's password connects it. Every refusal is the one `failed`.

const FAILED = { ok: false, failure: 'failed' }

let store: InMemoryAccountStore
let emails: RecordingEmailSender
let background: QueuedBackgroundTasks
let ports: GoogleConnectPorts
let ada: AccountId
let answer: PendingLink

// Each test is a different connection, so the limit counts each on its own
let connection = 0
const connect = (password = ADA.password, ip = `10.1.0.${++connection}`) =>
  connectGoogleWithPassword(ports, () => new Date(), { password }, ip, background)
const linkedTo = (subject: string) => store.providerLinks.accountLinkedTo(GOOGLE, subject)
/** Parks Google's answer for `email` in this browser, as the sign-in callback does. */
const park = async (email: string) => {
  answer = googleAnswerFor(email)
  await store.pendingLinks.openForThisBrowser(answer, new Date())
}

beforeEach(async () => {
  vi.useFakeTimers({ now: GOOGLE_NOW, toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  store = inMemoryAccountStore([...ACCOUNTS, AGENT])
  emails = recordingEmailSender()
  background = queuedBackgroundTasks()
  const { pendingLinks, providerLinks, sessions } = store
  ports = { pendingLinks, accounts: store, providerLinks, sessions, emails }
  ada = store.idOf(ADA.email)
  await park(ADA.email)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('connectGoogleWithPassword (the password step at sign-in)', () => {
  it('links Google and signs in only after the right password for the verified email', async () => {
    const isPasswordFor = vi.spyOn(store, 'isPasswordFor')
    expect(await connect()).toEqual({ ok: true })
    // The email is the one Google verified, read from the parked answer: never from input
    expect(isPasswordFor).toHaveBeenCalledExactlyOnceWith(ADA.email, ADA.password)
    expect(await linkedTo(answer.subject)).toBe(ada)
    expect(await store.sessions.current()).toMatchObject({ id: ada, email: ADA.email })
    // The note goes out after the answer, to the account's own address
    expect(emails.sent).toEqual([])
    expect(background.queued).toEqual(['Google connected note'])
    await background.runAll()
    expect(emails.sent.map(({ to }) => to)).toEqual([ADA.email])
  })

  it('dates the note when it is sent, once the password checked out (#1904)', async () => {
    // The password check takes a while, as a slow hash does
    const sentAt = new Date(GOOGLE_NOW.getTime() + 2_000)
    const isPasswordFor = store.isPasswordFor.bind(store)
    vi.spyOn(store, 'isPasswordFor').mockImplementation(async (email, password) => {
      vi.setSystemTime(sentAt)
      return isPasswordFor(email, password)
    })

    expect(await connect()).toEqual({ ok: true })
    await background.runAll()

    expect(emails.sent).toEqual([{ ...toGoogleConnectedEmail({ at: sentAt }), to: ADA.email }])
  })

  it('links the account that uses the verified address, never the one signed in here', async () => {
    expect(await store.signIn({ ...GRACE, rememberMe: false })).toBe('signed-in')

    expect(await connect()).toEqual({ ok: true })

    expect(await linkedTo(answer.subject)).toBe(ada)
    expect(await store.providerLinks.isLinked(store.idOf(GRACE.email), GOOGLE)).toBe(false)
    expect(await store.sessions.current()).toMatchObject({ id: ada })
  })

  it('writes the link before it signs in', async () => {
    const link = vi.spyOn(store.providerLinks, 'link')
    const startFor = vi.spyOn(store.sessions, 'startFor')
    await connect()
    expect(startFor).toHaveBeenCalledExactlyOnceWith(ada, { rememberMe: false })
    expect(link.mock.invocationCallOrder[0]).toBeLessThan(startFor.mock.invocationCallOrder[0] ?? 0)
  })

  it('refuses a wrong password with the one failure, and links and signs in nothing', async () => {
    expect(await connect(WRONG_PASSWORD)).toEqual(FAILED)
    expect(await linkedTo(answer.subject)).toBeNull()
    expect(await store.sessions.current()).toBeNull()
    expect(background.queued).toEqual([])
  })

  it('uses the parked answer up on every try, a wrong password included', async () => {
    const take = vi.spyOn(store.pendingLinks, 'takeForThisBrowser')
    expect(await connect(WRONG_PASSWORD)).toEqual(FAILED)
    expect(take).toHaveBeenCalledOnce()

    // Google has to be asked again: the right password no longer finds the answer
    expect(await connect()).toEqual(FAILED)
    expect(await linkedTo(answer.subject)).toBeNull()
  })

  it.each([
    ['nothing parked in this browser', async () => store.useBrowser('another')],
    ['an expired answer', async () => vi.setSystemTime(GOOGLE_NOW.getTime() + PENDING_LINK_TTL_MS)],
    ['a used answer', async () => void (await store.pendingLinks.takeForThisBrowser(new Date()))],
  ])('gives the one failure for %s, without checking any password', async (_, arrange) => {
    await arrange()
    const isPasswordFor = vi.spyOn(store, 'isPasswordFor')
    expect(await connect()).toEqual(FAILED)
    expect(isPasswordFor).not.toHaveBeenCalled()
    expect(await store.sessions.current()).toBeNull()
  })

  it.each([
    ['a locked account', ADA.email, () => lockOut(store, ADA.email)],
    ['an unverified account', UNCONFIRMED.email, async () => {}],
    ['an agent account', AGENT.email, async () => {}],
  ])(
    'gives the one failure for %s even when the password checks out',
    async (_, email, arrange) => {
      await arrange()
      await park(email)
      // Even past the password check, the sign-in rule still says no
      vi.spyOn(store, 'isPasswordFor').mockResolvedValue(true)
      expect(await connect()).toEqual(FAILED)
      expect(await linkedTo(answer.subject)).toBeNull()
      expect(await store.sessions.current()).toBeNull()
    },
  )

  it('gives the one failure for a locked account, with its own password', async () => {
    await lockOut(store, ADA.email)
    expect(await connect()).toEqual(FAILED)
    expect(await linkedTo(answer.subject)).toBeNull()
  })

  it('gives the one failure when no account uses the email any more', async () => {
    await park(NOBODY)
    vi.spyOn(store, 'isPasswordFor').mockResolvedValue(true)
    expect(await connect()).toEqual(FAILED)
    expect(await linkedTo(answer.subject)).toBeNull()
  })

  it('refuses a Google identity that is already on an account, and changes nothing', async () => {
    const grace = store.idOf(GRACE.email)
    await store.providerLinks.link(grace, GOOGLE, answer.subject)
    expect(await connect()).toEqual(FAILED)
    expect(await linkedTo(answer.subject)).toBe(grace)
    expect(await store.providerLinks.isLinked(ada, GOOGLE)).toBe(false)
    expect(await store.sessions.current()).toBeNull()
  })

  it('does not sign in when the link was not written (the account has a Google id already)', async () => {
    await store.providerLinks.link(ada, GOOGLE, newGoogleSubject())
    expect(await connect()).toEqual(FAILED)
    expect(await linkedTo(answer.subject)).toBeNull()
    expect(await store.sessions.current()).toBeNull()
    expect(background.queued).toEqual([])
  })

  it('turns any failure on our side into the same one failure, logged', async () => {
    vi.spyOn(store, 'isPasswordFor').mockRejectedValue(new Error('db down'))
    expect(await connect()).toEqual(FAILED)
    expect(console.error).toHaveBeenCalled()
  })

  it('stops one connection after 30 tries an hour, before the parked answer is touched', async () => {
    for (let i = 0; i < 30; i++) await connect(WRONG_PASSWORD, '10.9.9.9')
    const take = vi.spyOn(store.pendingLinks, 'takeForThisBrowser')
    await park(ADA.email)
    expect(await connect(ADA.password, '10.9.9.9')).toEqual({ ok: false, failure: 'too-many' })
    expect(take).not.toHaveBeenCalled()
    expect(await store.pendingLinks.isOpenForThisBrowser(new Date())).toBe(true)
  })
})
