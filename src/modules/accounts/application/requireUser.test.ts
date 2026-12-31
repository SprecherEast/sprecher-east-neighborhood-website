import { beforeEach, describe, expect, it } from 'vitest'

import { ACCOUNTS, ADA, EDITH, signIn } from '../testing/contract/fixtures'
import { type InMemoryAccountStore, inMemoryAccountStore } from '../testing/inMemoryAccountStore'
import { requireRole, requireUser } from './requireUser'

// On the in-memory store, held to the storage port's contract: Ada is a guest, Edith an editor.
// What a no looks like to a page (the redirect, the 404) is `ui/admitToPage.test.ts`.

let store: InMemoryAccountStore

beforeEach(() => {
  store = inMemoryAccountStore([...ACCOUNTS, EDITH])
})

/** The account signed in in the store's browser, as the session answers it. */
const signedIn = async () => {
  const user = await store.sessions.current()
  if (!user) throw new Error('Nobody is signed in')
  return user
}

describe('requireUser', () => {
  it('lets in the account signed in in this browser', async () => {
    expect(await signIn(store, EDITH.email, EDITH.password)).toBe('signed-in')

    expect(await requireUser(store.sessions)).toEqual({ ok: true, user: await signedIn() })
  })

  it('answers signed-out for a visitor', async () => {
    expect(await requireUser(store.sessions)).toEqual({ ok: false, reason: 'signed-out' })
  })

  it('answers signed-out once the browser signed out', async () => {
    expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')
    await store.sessions.end()

    expect(await requireUser(store.sessions)).toEqual({ ok: false, reason: 'signed-out' })
  })
})

describe('requireRole', () => {
  it('lets in an account with one of the roles', async () => {
    expect(await signIn(store, EDITH.email, EDITH.password)).toBe('signed-in')

    expect(await requireRole(store.sessions, 'admin', 'editor')).toEqual({
      ok: true,
      user: await signedIn(),
    })
  })

  it('answers wrong-role for an account signed in with another role', async () => {
    expect(await signIn(store, EDITH.email, EDITH.password)).toBe('signed-in')
    expect(await requireRole(store.sessions, 'admin')).toEqual({ ok: false, reason: 'wrong-role' })

    await store.sessions.end()
    expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')
    expect(await requireRole(store.sessions, 'admin', 'editor')).toEqual({
      ok: false,
      reason: 'wrong-role',
    })
    expect((await requireRole(store.sessions, 'guest')).ok).toBe(true)
  })

  it('answers signed-out for a visitor, before any role', async () => {
    expect(await requireRole(store.sessions, 'admin')).toEqual({ ok: false, reason: 'signed-out' })
  })
})
