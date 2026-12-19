import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  queuedBackgroundTasks,
  type QueuedBackgroundTasks,
} from '@/platform/lib/testing/queuedBackgroundTasks'
import {
  recordingEmailSender,
  type RecordingEmailSender,
} from '@/platform/lib/testing/recordingEmailSender'

import { PENDING_LINK_TTL_MS } from '../domain/googleLink'
import type { AccountId } from '../domain/ids'
import { RECENT_SIGN_IN_WINDOW_MS } from '../domain/signInSession'
import type { SocialProfile } from '../domain/socialSignIn'
import { ACCOUNTS, ADA, GRACE, MINUTE, signInAs } from '../testing/contract/fixtures'
import {
  GOOGLE,
  GOOGLE_NOW,
  GOOGLE_NOW_IN_NOTE,
  googleAnswerFor,
  newGoogleSubject,
} from '../testing/googleFixtures'
import { inMemoryAccountStore, type InMemoryAccountStore } from '../testing/inMemoryAccountStore'
import {
  beginGoogleLink,
  finishGoogleLink,
  type GoogleLinkFinishPorts,
  type GoogleLinkStartPorts,
  hasPendingGoogleLink,
  toAccount,
} from './connectGoogle'

// Connecting Google from the account page (#1338, decision 0020) on the in-memory store, held to
// the storage port's contract (#1896): the flow is bound to the session's own account, the sign-in
// must be recent, and the Google identity must be on no account. Ada is signed in in this browser
// at the moment the tests run; Grace is signed in in another.

let store: InMemoryAccountStore
let emails: RecordingEmailSender
let background: QueuedBackgroundTasks
let start: GoogleLinkStartPorts
let finish: GoogleLinkFinishPorts
let ada: AccountId
let grace: AccountId

/** What Google answered for Ada, with an identity no account holds yet. */
const adasAnswer = (over: Partial<SocialProfile> = {}): SocialProfile => ({
  provider: GOOGLE,
  subject: newGoogleSubject(),
  email: ADA.email,
  emailVerified: true,
  name: 'Ada',
  ...over,
})
const linkedTo = (subject: string) => store.providerLinks.accountLinkedTo(GOOGLE, subject)
const isLinked = (account: AccountId) => store.providerLinks.isLinked(account, GOOGLE)
const later = (ms: number) => vi.setSystemTime(GOOGLE_NOW.getTime() + ms)

beforeEach(async () => {
  vi.useFakeTimers({ now: GOOGLE_NOW, toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  store = inMemoryAccountStore(ACCOUNTS)
  emails = recordingEmailSender()
  background = queuedBackgroundTasks()
  const { sessions, providerLinks } = store
  start = { sessions, providerLinks }
  finish = { sessions, providerLinks, emails }
  const browsers = { store, sessions: store.sessions, useBrowser: store.useBrowser }
  grace = await signInAs(browsers, 'another', GRACE)
  ada = await signInAs(browsers, 'first', ADA)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('beginGoogleLink (from the account page)', () => {
  it('binds the flow to the session’s account when the sign-in is recent', async () => {
    expect(await beginGoogleLink(start, GOOGLE, new Date())).toEqual({ ok: true, accountId: ada })
  })

  it('asks for a new sign-in when the session is old or gone', async () => {
    const again = { ok: false, to: '/account?social=sign-in-again' }
    later(RECENT_SIGN_IN_WINDOW_MS + MINUTE)
    expect(await beginGoogleLink(start, GOOGLE, new Date())).toEqual(again)
    await store.sessions.end()
    expect(await beginGoogleLink(start, GOOGLE, new Date())).toEqual(again)
  })

  it('has nothing to connect when the account already has Google', async () => {
    await store.providerLinks.link(ada, GOOGLE, newGoogleSubject())
    expect(await beginGoogleLink(start, GOOGLE, new Date())).toEqual({ ok: false, to: '/account' })
  })

  it('starts nothing from a link on another site, and reads no session there', async () => {
    const signInSession = vi.spyOn(store.sessions, 'signInSession')
    expect(await beginGoogleLink(start, GOOGLE, new Date(), { fromAnotherSite: true })).toEqual({
      ok: false,
      to: '/account',
    })
    expect(signInSession).not.toHaveBeenCalled()
  })
})

describe('finishGoogleLink (from the account page)', () => {
  it('attaches Google to the session’s account and notes it, with no link in the note', async () => {
    const answer = adasAnswer()
    expect(await finishGoogleLink(finish, ada, answer, new Date(), background)).toBe(
      '/account?social=linked',
    )
    expect(await linkedTo(answer.subject)).toBe(ada)
    expect(emails.sent).toEqual([])
    expect(background.queued).toEqual(['Google connected note'])
    await background.runAll()
    const [note] = emails.sent
    expect(note?.to).toBe(ADA.email)
    expect(note?.subject).toBe('Google was connected to your account')
    expect(note?.text).toContain(GOOGLE_NOW_IN_NOTE)
    expect(note?.text).not.toMatch(/https?:/)
  })

  it('refuses when the sign-in went old at Google, writing nothing', async () => {
    later(RECENT_SIGN_IN_WINDOW_MS + MINUTE)
    expect(await finishGoogleLink(finish, ada, adasAnswer(), new Date(), background)).toBe(
      '/account?social=sign-in-again',
    )
    expect(await isLinked(ada)).toBe(false)
  })

  it('refuses a Google email Google didn’t verify, linking and noting nothing', async () => {
    const answer = adasAnswer({ emailVerified: false })
    expect(await finishGoogleLink(finish, ada, answer, new Date(), background)).toBe(
      '/account?social=failed',
    )
    expect(await isLinked(ada)).toBe(false)
    expect(background.queued).toEqual([])
  })

  it('refuses a flow that belongs to another account than the session', async () => {
    expect(await finishGoogleLink(finish, grace, adasAnswer(), new Date(), background)).toBe(
      '/account?social=failed',
    )
    expect(await isLinked(ada)).toBe(false)
    expect(await isLinked(grace)).toBe(false)
    expect(background.queued).toEqual([])
  })

  it('refuses with no session at all', async () => {
    await store.sessions.end()
    expect(await finishGoogleLink(finish, ada, adasAnswer(), new Date(), background)).toBe(
      '/account?social=sign-in-again',
    )
    expect(await isLinked(ada)).toBe(false)
  })

  it('refuses a Google identity already on any account, and changes nothing', async () => {
    const answer = adasAnswer()
    await store.providerLinks.link(grace, GOOGLE, answer.subject)
    expect(await finishGoogleLink(finish, ada, answer, new Date(), background)).toBe(
      '/account?social=taken',
    )
    expect(await linkedTo(answer.subject)).toBe(grace)
    expect(await isLinked(ada)).toBe(false)
  })

  it('answers failed, and sends no note, when the link isn’t written (the account already has one)', async () => {
    await store.providerLinks.link(ada, GOOGLE, newGoogleSubject())
    const answer = adasAnswer()
    expect(await finishGoogleLink(finish, ada, answer, new Date(), background)).toBe(
      '/account?social=failed',
    )
    expect(await linkedTo(answer.subject)).toBeNull()
    expect(background.queued).toEqual([])
  })

  it('logs a failure as the fixed message only', async () => {
    vi.spyOn(store.providerLinks, 'link').mockRejectedValue(new Error('db down: secret detail'))
    expect(await finishGoogleLink(finish, ada, adasAnswer(), new Date(), background)).toBe(
      '/account?social=failed',
    )
    expect(console.error).toHaveBeenCalled()
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret detail')
  })

  it('never lets a failed note undo the link', async () => {
    emails.failNext(new Error('smtp down'))
    expect(await finishGoogleLink(finish, ada, adasAnswer(), new Date(), background)).toBe(
      '/account?social=linked',
    )
    await background.runAll()
    expect(background.failed).toEqual(['Google connected note'])
    expect(await isLinked(ada)).toBe(true)
  })
})

describe('hasPendingGoogleLink', () => {
  it('is true only while this browser holds an open answer, and reads without taking', async () => {
    expect(await hasPendingGoogleLink(store.pendingLinks)).toBe(false)
    await store.pendingLinks.openForThisBrowser(googleAnswerFor(ADA.email), new Date())

    expect(await hasPendingGoogleLink(store.pendingLinks)).toBe(true)
    expect(await hasPendingGoogleLink(store.pendingLinks)).toBe(true)
    store.useBrowser('another')
    expect(await hasPendingGoogleLink(store.pendingLinks)).toBe(false)
    store.useBrowser('first')
    later(PENDING_LINK_TTL_MS)
    expect(await hasPendingGoogleLink(store.pendingLinks)).toBe(false)
  })

  it('is false once the answer is taken', async () => {
    await store.pendingLinks.openForThisBrowser(googleAnswerFor(ADA.email), new Date())
    await store.pendingLinks.takeForThisBrowser(new Date())
    expect(await hasPendingGoogleLink(store.pendingLinks)).toBe(false)
  })
})

describe('toAccount', () => {
  it('sends a fixed code to the account page', () => {
    expect(toAccount('linked')).toBe('/account?social=linked')
  })
})
