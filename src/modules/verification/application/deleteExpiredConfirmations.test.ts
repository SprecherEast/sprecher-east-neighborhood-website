import { describe, expect, it, vi } from 'vitest'

import {
  fakeConfirmation,
  inMemoryConfirmationStore,
  type HeldConfirmation,
} from '../testing/inMemoryConfirmationStore'
import { deleteExpiredConfirmations } from './deleteExpiredConfirmations'

const HOUR = 60 * 60 * 1000
const NOW = Date.parse('2026-10-24T12:00:00.000Z')
const iso = (ms: number) => new Date(ms).toISOString()
/** 12 calendar months before NOW. */
const YEAR_AGO = Date.parse('2025-10-24T12:00:00.000Z')

/** A keeper that still needs these addresses. */
const keeping = (...addresses: string[]) => vi.fn(async () => new Set(addresses))

/** A record held by the store: its address, when it was confirmed and when its last link went. */
const held = (
  id: string,
  email: string,
  confirmedAt: number | null,
  lastSentAt: number | null,
): HeldConfirmation => ({
  confirmation: fakeConfirmation({
    id,
    email,
    confirmedAt: confirmedAt === null ? null : iso(confirmedAt),
  }),
  token: `token${id}`.padEnd(43, '-'),
  lastSentAt: lastSentAt === null ? null : iso(lastSentAt),
})

/** The addresses the store still holds, of those given. */
async function stillHeld(store: ReturnType<typeof inMemoryConfirmationStore>, addresses: string[]) {
  const found = await Promise.all(addresses.map((address) => store.findByAddress(address)))
  return addresses.filter((_, index) => found[index] !== null)
}

describe('deleteExpiredConfirmations (#274)', () => {
  it('deletes an unconfirmed address 48 hours after its last link, not before', async () => {
    const store = inMemoryConfirmationStore([
      held('1', 'stale@example.com', null, NOW - 48 * HOUR - 1),
      held('2', 'fresh@example.com', null, NOW - 48 * HOUR),
    ])

    expect(await deleteExpiredConfirmations(store, [], NOW)).toEqual({
      unconfirmed: 1,
      confirmed: 0,
    })
    expect(await stillHeld(store, ['stale@example.com', 'fresh@example.com'])).toEqual([
      'fresh@example.com',
    ])
  })

  it('deletes a confirmed address 12 months after it was confirmed when nothing still needs it', async () => {
    const store = inMemoryConfirmationStore([
      held('1', 'old@example.com', YEAR_AGO - 1, YEAR_AGO),
      held('2', 'recent@example.com', YEAR_AGO, YEAR_AGO),
    ])

    expect(await deleteExpiredConfirmations(store, [keeping()], NOW)).toEqual({
      unconfirmed: 0,
      confirmed: 1,
    })
    expect(await stillHeld(store, ['old@example.com', 'recent@example.com'])).toEqual([
      'recent@example.com',
    ])
  })

  it('keeps a confirmed address any keeper still needs (a kept message, an account)', async () => {
    const old = YEAR_AGO - HOUR
    const store = inMemoryConfirmationStore([
      held('1', 'writes@example.com', old, old),
      held('2', 'resident@example.com', old, old),
      held('3', 'gone@example.com', old, old),
    ])
    const messages = keeping('writes@example.com')
    const accounts = keeping('resident@example.com')

    expect(await deleteExpiredConfirmations(store, [messages, accounts], NOW)).toEqual({
      unconfirmed: 0,
      confirmed: 1,
    })

    const asked = ['writes@example.com', 'resident@example.com', 'gone@example.com']
    expect(await stillHeld(store, asked)).toEqual(['writes@example.com', 'resident@example.com'])
    expect(messages).toHaveBeenCalledExactlyOnceWith(asked)
    expect(accounts).toHaveBeenCalledExactlyOnceWith(asked)
  })

  it('deletes only what no keeper needs, re-checked with the same cutoff it listed by', async () => {
    const old = YEAR_AGO - HOUR
    const store = inMemoryConfirmationStore([
      held('1', 'kept@example.com', old, old),
      held('2', 'gone@example.com', old, old),
    ])
    vi.spyOn(store, 'listConfirmedBefore')
    vi.spyOn(store, 'deleteStillConfirmedBefore')

    await deleteExpiredConfirmations(store, [keeping('kept@example.com')], NOW)

    const cutoff = iso(YEAR_AGO)
    expect(store.listConfirmedBefore).toHaveBeenCalledExactlyOnceWith(cutoff)
    expect(store.deleteStillConfirmedBefore).toHaveBeenCalledExactlyOnceWith(['2'], cutoff)
  })

  it('deletes nothing confirmed when a keeper fails, so the next run tries again', async () => {
    const store = inMemoryConfirmationStore([held('1', 'old@example.com', YEAR_AGO - 1, null)])
    vi.spyOn(store, 'deleteStillConfirmedBefore')
    const failing = vi.fn(async (): Promise<Set<string>> => {
      throw new Error('database busy')
    })
    const later = keeping()

    await expect(deleteExpiredConfirmations(store, [failing, later], NOW)).rejects.toThrow(
      'database busy',
    )
    expect(later).not.toHaveBeenCalled()
    expect(store.deleteStillConfirmedBefore).not.toHaveBeenCalled()
    expect(await stillHeld(store, ['old@example.com'])).toEqual(['old@example.com'])
  })

  it('deletes the unconfirmed before it asks any keeper', async () => {
    const store = inMemoryConfirmationStore([
      held('1', 'stale@example.com', null, NOW - 49 * HOUR),
      held('2', 'old@example.com', YEAR_AGO - 1, null),
    ])
    const failing = vi.fn(async (): Promise<Set<string>> => {
      throw new Error('database busy')
    })

    await expect(deleteExpiredConfirmations(store, [failing], NOW)).rejects.toThrow()
    expect(await stillHeld(store, ['stale@example.com', 'old@example.com'])).toEqual([
      'old@example.com',
    ])
  })

  it('asks no keeper and deletes nothing confirmed when no confirmed address is old enough', async () => {
    const store = inMemoryConfirmationStore([held('1', 'recent@example.com', YEAR_AGO, null)])
    vi.spyOn(store, 'deleteStillConfirmedBefore')
    const keeper = keeping()

    expect(await deleteExpiredConfirmations(store, [keeper], NOW)).toEqual({
      unconfirmed: 0,
      confirmed: 0,
    })
    expect(keeper).not.toHaveBeenCalled()
    expect(store.deleteStillConfirmedBefore).not.toHaveBeenCalled()
  })
})
