import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  recordingEmailSender,
  type RecordingEmailSender,
} from '@/platform/lib/testing/recordingEmailSender'

import type { AccountId } from '../domain/ids'
import { toPasskeyRemovedEmail } from '../domain/passkeyEmail'
import { toPasswordResetNote } from '../domain/passwordResetNote'
import type { AccountHookFlows } from '../domain/ports'
import { ACCOUNTS, ADA, GRACE } from '../testing/contract/fixtures'
import { GOOGLE, GOOGLE_NOW, GOOGLE_NOW_IN_NOTE, newGoogleSubject } from '../testing/googleFixtures'
import { inMemoryAccountStore, type InMemoryAccountStore } from '../testing/inMemoryAccountStore'
import { NEVER_GIVEN_ACCOUNT, newPasskey } from '../testing/passkeyFixtures'
import { accountHookFlows } from './accountHookFlows'

// The notes Accounts' CMS hooks ask for (#1316, #1353, #1901), on the in-memory stores held to the
// storage port's contract, as `cms.ts` binds them on the adapter: each goes to the account's own
// address, read from the store, and a failure is logged, never thrown.

let store: InMemoryAccountStore
let emails: RecordingEmailSender
let log: { error: ReturnType<typeof vi.fn<(message: string) => void>> }
let clock: ReturnType<typeof vi.fn<() => Date>>
let flows: AccountHookFlows
let ada: AccountId
let grace: AccountId

beforeEach(() => {
  vi.useFakeTimers({ now: GOOGLE_NOW, toFake: ['Date'] })
  store = inMemoryAccountStore(ACCOUNTS)
  emails = recordingEmailSender()
  log = { error: vi.fn<(message: string) => void>() }
  // The clock `cms.ts` binds, here the test's own stopped one
  clock = vi.fn(() => new Date())
  flows = accountHookFlows({
    accounts: store,
    passkeys: store.passkeys,
    providerLinks: store.providerLinks,
    emails,
    log,
    clock,
  })
  ada = store.idOf(ADA.email)
  grace = store.idOf(GRACE.email)
})
afterEach(() => {
  vi.useRealTimers()
})

describe('passkeyWasRemoved (#1316)', () => {
  it('mails the account’s own address the note a resident’s own removal sends, at this moment', async () => {
    await flows.passkeyWasRemoved({ account: ada, label: 'Kitchen tablet' })

    expect(emails.sent).toEqual([
      { ...toPasskeyRemovedEmail({ label: 'Kitchen tablet', at: GOOGLE_NOW }), to: ADA.email },
    ])
    expect(emails.sent[0]?.text).toContain(GOOGLE_NOW_IN_NOTE)
    expect(emails.sent[0]?.text + (emails.sent[0]?.html ?? '')).not.toMatch(/https?:|href=/)
  })

  it('dates the note from the clock it was given, read when the hook runs (#1904)', async () => {
    expect(clock).not.toHaveBeenCalled()
    const later = new Date(GOOGLE_NOW.getTime() + 3_600_000)
    clock.mockReturnValueOnce(later)

    await flows.passkeyWasRemoved({ account: ada, label: 'Kitchen tablet' })

    expect(clock).toHaveBeenCalledOnce()
    expect(emails.sent).toEqual([
      { ...toPasskeyRemovedEmail({ label: 'Kitchen tablet', at: later }), to: ADA.email },
    ])
  })

  it('sends nothing for an account the store doesn’t hold', async () => {
    await flows.passkeyWasRemoved({ account: NEVER_GIVEN_ACCOUNT, label: 'Phone' })
    expect(emails.sent).toEqual([])
    expect(log.error).not.toHaveBeenCalled()
  })

  it('logs a failed send by the error’s class name only, and resolves', async () => {
    emails.failNext(new Error(`smtp refused ${ADA.email}`))
    await expect(flows.passkeyWasRemoved({ account: ada, label: 'Phone' })).resolves.toBeUndefined()
    expect(log.error).toHaveBeenCalledExactlyOnceWith('Passkey removed note failed (Error)')
  })
})

describe('passwordWasReset (#1353)', () => {
  it('mails the account’s own address its Google login and its passkeys, oldest first', async () => {
    await store.providerLinks.link(ada, GOOGLE, newGoogleSubject())
    store.passkeys.add(newPasskey(ada, { label: 'Work laptop' }))
    vi.setSystemTime(GOOGLE_NOW.getTime() + 60_000)
    store.passkeys.add(newPasskey(ada, { label: 'My phone' }))

    await flows.passwordWasReset(ada)

    expect(emails.sent).toHaveLength(1)
    const [mail] = emails.sent
    expect(mail).toMatchObject({ to: ADA.email, subject: 'Your password was reset' })
    const lines = mail?.text.split('\n') ?? []
    expect(lines).toContain('Google')
    expect(lines.filter((line) => line.startsWith('Passkey'))).toEqual([
      'Passkey “Work laptop”, added Dec 5, 2026',
      'Passkey “My phone”, added Dec 5, 2026',
    ])
  })

  it('dates the note from the clock it was given, read when the hook runs (#1904)', async () => {
    const later = new Date(GOOGLE_NOW.getTime() + 3_600_000)
    clock.mockReturnValueOnce(later)

    await flows.passwordWasReset(ada)

    expect(clock).toHaveBeenCalledOnce()
    expect(emails.sent).toEqual([
      { ...toPasswordResetNote({ at: later, providers: [], passkeys: [] }), to: ADA.email },
    ])
  })

  it('lists none of another account’s ways in', async () => {
    await store.providerLinks.link(grace, GOOGLE, newGoogleSubject())
    store.passkeys.add(newPasskey(grace, { label: 'Grace’s key' }))

    await flows.passwordWasReset(ada)

    expect(emails.sent).toHaveLength(1)
    expect(emails.sent[0]?.to).toBe(ADA.email)
    expect(emails.sent[0]?.text).toMatch(/Only your new password can log in/)
    expect(emails.sent[0]?.text).not.toMatch(/Google|Grace/)
  })

  it('sends nothing for an account the store doesn’t hold', async () => {
    await flows.passwordWasReset(NEVER_GIVEN_ACCOUNT)
    expect(emails.sent).toEqual([])
  })

  it('logs a failed read or send by the error’s class name only, and resolves', async () => {
    vi.spyOn(store.passkeys, 'listFor').mockRejectedValueOnce(new TypeError(`db down ${ADA.email}`))
    await expect(flows.passwordWasReset(ada)).resolves.toBeUndefined()
    emails.failNext(new Error('smtp down'))
    await expect(flows.passwordWasReset(ada)).resolves.toBeUndefined()

    expect(emails.sent).toEqual([])
    expect(log.error.mock.calls).toEqual([
      ['Password reset note failed (TypeError)'],
      ['Password reset note failed (Error)'],
    ])
  })
})
