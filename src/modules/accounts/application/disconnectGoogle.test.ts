import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  queuedBackgroundTasks,
  type QueuedBackgroundTasks,
} from '@/platform/lib/testing/queuedBackgroundTasks'
import {
  recordingEmailSender,
  type RecordingEmailSender,
} from '@/platform/lib/testing/recordingEmailSender'

import type { AccountId } from '../domain/ids'
import { RECENT_SIGN_IN_WINDOW_MS } from '../domain/signInSession'
import { ACCOUNTS, ADA, GRACE, signInAs } from '../testing/contract/fixtures'
import { GOOGLE, GOOGLE_NOW, GOOGLE_NOW_IN_NOTE, newGoogleSubject } from '../testing/googleFixtures'
import { inMemoryAccountStore, type InMemoryAccountStore } from '../testing/inMemoryAccountStore'
import { disconnectGoogle, type GoogleDisconnectPorts } from './disconnectGoogle'

// Disconnecting Google from the account page (#1353, decision 0020) on the in-memory store, held
// to the storage port's contract (#1895): the order of the checks, what each refusal answers, and
// that only the session's own account is ever changed. Ada is signed in in this browser; Grace is
// another account.

let store: InMemoryAccountStore
let emails: RecordingEmailSender
let background: QueuedBackgroundTasks
let ports: GoogleDisconnectPorts
let ada: AccountId
let grace: AccountId

const isLinked = (account: AccountId) => store.providerLinks.isLinked(account, GOOGLE)

const FAILED = { ok: false, failure: 'failed' }
const SIGN_IN_AGAIN = { ok: false, failure: 'sign-in-again' }

beforeEach(async () => {
  vi.useFakeTimers({ now: GOOGLE_NOW, toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  store = inMemoryAccountStore(ACCOUNTS)
  emails = recordingEmailSender()
  background = queuedBackgroundTasks()
  ports = { providerLinks: store.providerLinks, sessions: store.sessions, emails }
  const browsers = { store, sessions: store.sessions, useBrowser: store.useBrowser }
  grace = await signInAs(browsers, 'another', GRACE)
  ada = await signInAs(browsers, 'first', ADA)
  await store.providerLinks.link(ada, GOOGLE, newGoogleSubject())
  await store.providerLinks.link(grace, GOOGLE, newGoogleSubject())
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('disconnectGoogle', () => {
  it('clears the session’s own Google link, then sends the note after the response', async () => {
    expect(await disconnectGoogle(ports, new Date(), background)).toEqual({ ok: true })

    expect(await isLinked(ada)).toBe(false)
    expect(await isLinked(grace)).toBe(true)
    expect(emails.sent).toEqual([])
    expect(background.queued).toEqual(['Google disconnected note'])
    await background.runAll()
    const [note] = emails.sent
    expect(note?.to).toBe(ADA.email)
    expect(note?.subject).toBe('Google was disconnected from your account')
    expect(note?.text).toContain(GOOGLE_NOW_IN_NOTE)
  })

  it('asks for a fresh sign-in when nobody is signed in, and changes nothing', async () => {
    await store.sessions.end()
    const unlink = vi.spyOn(store.providerLinks, 'unlink')

    expect(await disconnectGoogle(ports, new Date(), background)).toEqual(SIGN_IN_AGAIN)

    expect(unlink).not.toHaveBeenCalled()
    expect(await isLinked(ada)).toBe(true)
  })

  it('asks for a fresh sign-in when the sign-in is too old, and changes nothing', async () => {
    vi.setSystemTime(GOOGLE_NOW.getTime() + RECENT_SIGN_IN_WINDOW_MS + 1)

    expect(await disconnectGoogle(ports, new Date(), background)).toEqual(SIGN_IN_AGAIN)

    expect(await isLinked(ada)).toBe(true)
    expect(background.queued).toEqual([])
  })

  it('asks for a fresh sign-in when the time of the sign-in is unknown', async () => {
    const session = await store.sessions.signInSession()
    if (!session) throw new Error('Ada is not signed in')
    vi.spyOn(store.sessions, 'signInSession').mockResolvedValue({ ...session, signedInAt: null })

    expect(await disconnectGoogle(ports, new Date(), background)).toEqual(SIGN_IN_AGAIN)

    expect(await isLinked(ada)).toBe(true)
  })

  it('fails with no note when the account has no Google link to clear, such as a second click', async () => {
    expect(await disconnectGoogle(ports, new Date(), background)).toEqual({ ok: true })

    expect(await disconnectGoogle(ports, new Date(), background)).toEqual(FAILED)

    expect(background.queued).toEqual(['Google disconnected note'])
    expect(await isLinked(grace)).toBe(true)
  })

  it('answers failed, never a throw, when the store breaks, and sends nothing', async () => {
    vi.spyOn(store.providerLinks, 'unlink').mockRejectedValue(new Error('db down'))

    expect(await disconnectGoogle(ports, new Date(), background)).toEqual(FAILED)

    expect(background.queued).toEqual([])
  })

  it('keeps the disconnect when the note fails to send', async () => {
    emails.failNext(new Error('smtp down'))

    expect(await disconnectGoogle(ports, new Date(), background)).toEqual({ ok: true })
    await background.runAll()

    expect(background.failed).toEqual(['Google disconnected note'])
    expect(await isLinked(ada)).toBe(false)
  })
})
