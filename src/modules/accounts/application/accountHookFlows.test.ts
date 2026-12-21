import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AccountId } from '../domain/ids'
import type { AccountHookFlows } from '../domain/ports'
import { ACCOUNTS, ADA, GRACE } from '../testing/contract/fixtures'
import { GOOGLE, GOOGLE_NOW, newGoogleSubject } from '../testing/googleFixtures'
import { inMemoryAccountStore, type InMemoryAccountStore } from '../testing/inMemoryAccountStore'
import { NEVER_GIVEN_ACCOUNT, newPasskey } from '../testing/passkeyFixtures'
import { recordingAccountNotes, type RecordingAccountNotes } from '../testing/recordingAccountNotes'
import { accountHookFlows } from './accountHookFlows'

// The notes Accounts' CMS hooks ask for (#1316, #1353, #1901), on the in-memory stores held to the
// storage port's contract, as `cms.ts` binds them on the adapter: each goes to the account's own
// address, read from the store, and a failure is logged, never thrown. What a note says is the
// notes adapter's, pinned by its contract (`data/accountNotes.test.ts`).

let store: InMemoryAccountStore
let notes: RecordingAccountNotes
let log: { error: ReturnType<typeof vi.fn<(message: string) => void>> }
let clock: ReturnType<typeof vi.fn<() => Date>>
let flows: AccountHookFlows
let ada: AccountId
let grace: AccountId

beforeEach(() => {
  vi.useFakeTimers({ now: GOOGLE_NOW, toFake: ['Date'] })
  store = inMemoryAccountStore(ACCOUNTS)
  notes = recordingAccountNotes()
  log = { error: vi.fn<(message: string) => void>() }
  // The clock `cms.ts` binds, here the test's own stopped one
  clock = vi.fn(() => new Date())
  flows = accountHookFlows({
    accounts: store,
    passkeys: store.passkeys,
    providerLinks: store.providerLinks,
    notes,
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

    expect(notes.sent).toEqual([
      { note: 'passkeyRemoved', to: ADA.email, label: 'Kitchen tablet', at: GOOGLE_NOW },
    ])
  })

  it('dates the note from the clock it was given, read when the hook runs (#1904)', async () => {
    expect(clock).not.toHaveBeenCalled()
    const later = new Date(GOOGLE_NOW.getTime() + 3_600_000)
    clock.mockReturnValueOnce(later)

    await flows.passkeyWasRemoved({ account: ada, label: 'Kitchen tablet' })

    expect(clock).toHaveBeenCalledOnce()
    expect(notes.sent).toEqual([
      { note: 'passkeyRemoved', to: ADA.email, label: 'Kitchen tablet', at: later },
    ])
  })

  it('sends nothing for an account the store doesn’t hold', async () => {
    await flows.passkeyWasRemoved({ account: NEVER_GIVEN_ACCOUNT, label: 'Phone' })
    expect(notes.sent).toEqual([])
    expect(log.error).not.toHaveBeenCalled()
  })

  it('logs a failed send by the error’s class name only, and resolves', async () => {
    notes.failNext(new Error(`smtp refused ${ADA.email}`))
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

    expect(notes.sent).toEqual([
      {
        note: 'passwordReset',
        to: ADA.email,
        at: new Date(GOOGLE_NOW.getTime() + 60_000),
        providers: [GOOGLE],
        passkeys: [
          { label: 'Work laptop', addedAt: GOOGLE_NOW },
          { label: 'My phone', addedAt: new Date(GOOGLE_NOW.getTime() + 60_000) },
        ],
      },
    ])
  })

  it('dates the note from the clock it was given, read when the hook runs (#1904)', async () => {
    const later = new Date(GOOGLE_NOW.getTime() + 3_600_000)
    clock.mockReturnValueOnce(later)

    await flows.passwordWasReset(ada)

    expect(clock).toHaveBeenCalledOnce()
    expect(notes.sent).toEqual([
      { note: 'passwordReset', to: ADA.email, at: later, providers: [], passkeys: [] },
    ])
  })

  it('lists none of another account’s ways in', async () => {
    await store.providerLinks.link(grace, GOOGLE, newGoogleSubject())
    store.passkeys.add(newPasskey(grace, { label: 'Grace’s key' }))

    await flows.passwordWasReset(ada)

    expect(notes.sent).toEqual([
      { note: 'passwordReset', to: ADA.email, at: GOOGLE_NOW, providers: [], passkeys: [] },
    ])
  })

  it('sends nothing for an account the store doesn’t hold', async () => {
    await flows.passwordWasReset(NEVER_GIVEN_ACCOUNT)
    expect(notes.sent).toEqual([])
  })

  it('logs a failed read or send by the error’s class name only, and resolves', async () => {
    vi.spyOn(store.passkeys, 'listFor').mockRejectedValueOnce(new TypeError(`db down ${ADA.email}`))
    await expect(flows.passwordWasReset(ada)).resolves.toBeUndefined()
    notes.failNext(new Error('smtp down'))
    await expect(flows.passwordWasReset(ada)).resolves.toBeUndefined()

    expect(notes.sent).toEqual([])
    expect(log.error.mock.calls).toEqual([
      ['Password reset note failed (TypeError)'],
      ['Password reset note failed (Error)'],
    ])
  })
})
