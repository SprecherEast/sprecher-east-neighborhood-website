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
import { inMemoryAccountStore, type InMemoryAccountStore } from '../testing/inMemoryAccountStore'
import { NEVER_GIVEN_PASSKEY, newPasskey } from '../testing/passkeyFixtures'
import { getOwnPasskeys, removePasskey, type PasskeyRemovalPorts } from './removePasskey'

// Removing a passkey on the in-memory store, held to the storage port's contract (#1890): the
// order of the checks, what each refusal answers, and that only the session's own passkey is ever
// removed. Ada is signed in in this browser; Grace is another account.

const NOW = new Date('2026-11-20T12:00:00.000Z')
let store: InMemoryAccountStore
let emails: RecordingEmailSender
let background: QueuedBackgroundTasks
let ports: PasskeyRemovalPorts
let ada: AccountId
let grace: AccountId

/** Gives `account` a passkey with this label; gives its id. */
const give = (account: AccountId, label = 'My phone') =>
  store.passkeys.add(newPasskey(account, { label }))

const labelsOf = async (account: AccountId) =>
  (await store.passkeys.listFor(account)).map(({ label }) => label)

const FAILED = { ok: false, failure: 'failed' }
const SIGN_IN_AGAIN = { ok: false, failure: 'sign-in-again' }

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  store = inMemoryAccountStore(ACCOUNTS)
  emails = recordingEmailSender()
  background = queuedBackgroundTasks()
  ports = { passkeys: store.passkeys, sessions: store.sessions, emails }
  const browsers = { store, sessions: store.sessions, useBrowser: store.useBrowser }
  grace = await signInAs(browsers, 'another', GRACE)
  ada = await signInAs(browsers, 'first', ADA)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('removePasskey', () => {
  it('removes the session’s own passkey, then sends the note after the response', async () => {
    const phone = give(ada)
    give(ada, 'Laptop')

    expect(await removePasskey(ports, new Date(), { passkeyId: phone }, background)).toEqual({
      ok: true,
    })

    expect(await labelsOf(ada)).toEqual(['Laptop'])
    expect(emails.sent).toEqual([])
    expect(background.queued).toEqual(['Passkey removed note'])
    await background.runAll()
    const [note] = emails.sent
    expect(note?.to).toBe(ADA.email)
    expect(note?.text).toContain('“My phone”')
    expect(note?.text).toContain('Nov 20, 2026, 6:00 AM CST')
  })

  it('refuses another account’s passkey with the same failure as a missing one, and leaves it', async () => {
    const graces = give(grace, 'Security key')

    expect(await removePasskey(ports, new Date(), { passkeyId: graces }, background)).toEqual(
      FAILED,
    )
    expect(
      await removePasskey(ports, new Date(), { passkeyId: NEVER_GIVEN_PASSKEY }, background),
    ).toEqual(FAILED)

    expect(await labelsOf(grace)).toEqual(['Security key'])
    expect(background.queued).toEqual([])
  })

  it('refuses when nobody is signed in, before reading the passkey', async () => {
    const phone = give(ada)
    await store.sessions.end()
    const find = vi.spyOn(store.passkeys, 'find')

    expect(await removePasskey(ports, new Date(), { passkeyId: phone }, background)).toEqual(
      SIGN_IN_AGAIN,
    )

    expect(find).not.toHaveBeenCalled()
    expect(await labelsOf(ada)).toEqual(['My phone'])
  })

  it('asks for a new sign-in when the session is too old, and removes nothing', async () => {
    const phone = give(ada)
    vi.setSystemTime(NOW.getTime() + RECENT_SIGN_IN_WINDOW_MS + 1)

    expect(await removePasskey(ports, new Date(), { passkeyId: phone }, background)).toEqual(
      SIGN_IN_AGAIN,
    )

    expect(await labelsOf(ada)).toEqual(['My phone'])
    expect(background.queued).toEqual([])
  })

  it('sends no note when the removal finds nothing, such as a second click after the first went through', async () => {
    const phone = give(ada)
    expect(await removePasskey(ports, new Date(), { passkeyId: phone }, background)).toEqual({
      ok: true,
    })

    expect(await removePasskey(ports, new Date(), { passkeyId: phone }, background)).toEqual(FAILED)

    expect(background.queued).toEqual(['Passkey removed note'])
  })

  it('answers failed, never a throw, when the store breaks, and sends nothing', async () => {
    const phone = give(ada)
    vi.spyOn(store.passkeys, 'removeOwn').mockRejectedValue(new Error('db down'))

    expect(await removePasskey(ports, new Date(), { passkeyId: phone }, background)).toEqual(FAILED)

    expect(background.queued).toEqual([])
  })

  it('a failed note never undoes the removal', async () => {
    const phone = give(ada)
    emails.failNext(new Error('smtp down'))

    expect(await removePasskey(ports, new Date(), { passkeyId: phone }, background)).toEqual({
      ok: true,
    })
    await background.runAll()

    expect(background.failed).toEqual(['Passkey removed note'])
    expect(await labelsOf(ada)).toEqual([])
  })

  it('lets the last passkey go: email and password remain', async () => {
    const phone = give(ada)

    expect(await removePasskey(ports, new Date(), { passkeyId: phone }, background)).toEqual({
      ok: true,
    })

    expect(await labelsOf(ada)).toEqual([])
  })
})

describe('getOwnPasskeys', () => {
  it('lists the account’s passkeys as plain items, without the key material', async () => {
    const phone = give(ada)
    give(grace, 'Security key')

    expect(await getOwnPasskeys(store.passkeys, ada)).toEqual([
      { id: phone, label: 'My phone', addedAt: NOW.toISOString(), lastUsedAt: null },
    ])
  })
})
