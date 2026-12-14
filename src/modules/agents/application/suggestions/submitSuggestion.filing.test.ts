import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Filing, ItemId, StoreAnswer, SuggestedItem } from '@/platform/lib'

import { type Harness, harness, POST, SCOUT } from '../../testing/submitHarness'

/*
 * Filing a suggestion once it is built (#1933), on the fakes: what the store answers and the race
 * with another call. Filing never publishes (#2040), so the store is asked once, for a held draft,
 * and whatever it answers, a refusal or a failure included, reaches the caller as it came: there is
 * no publish attempt to fall back from. Here an intake answers each call as the test says; the
 * steps before are `submitSuggestion.test.ts`.
 */

let h: Harness

beforeEach(() => {
  h = harness()
})

/** An intake whose `store` answers each call in turn, and finds `found` by source id. */
function intakeAnswering(found: ItemId | null, ...answers: Array<StoreAnswer | Error>) {
  const queue = [...answers]
  return {
    readBody: h.posts.intake.readBody,
    findStored: vi.fn(async (by: { contentHash?: string }) =>
      by.contentHash === undefined ? found : null,
    ),
    store: vi.fn(async (_suggestion: SuggestedItem, _filing: Filing): Promise<StoreAnswer> => {
      const next = queue.shift()
      if (next === undefined) throw new Error('No answer left')
      if (next instanceof Error) throw next
      return next
    }),
    hold: vi.fn(async () => {}),
  }
}

describe('7. the store’s answer, and the race', () => {
  it('answers what was stored, not what was hoped for', async () => {
    const intake = intakeAnswering(null, { status: 'stored', id: '7', published: false })
    expect(await h.submit(POST, SCOUT, h.stores({ posts: intake }))).toEqual({
      status: 'created',
      id: '7',
      published: false,
    })
  })

  it('answers duplicate with the other call’s id when two calls race', async () => {
    const intake = intakeAnswering(null, { status: 'duplicate' })
    intake.findStored.mockResolvedValueOnce(null).mockResolvedValueOnce('9')
    expect(await h.submit(POST, SCOUT, h.stores({ posts: intake }))).toEqual({
      status: 'duplicate',
      id: '9',
    })
    expect(intake.findStored).toHaveBeenLastCalledWith({
      externalId: POST.externalId,
      contentHash: POST.contentHash,
    })
    expect(intake.store).toHaveBeenCalledOnce()
  })

  it('refuses, rather than answer an id, when the item it raced with is gone', async () => {
    const intake = intakeAnswering(null, { status: 'duplicate' })
    expect(await h.submit(POST, SCOUT, h.stores({ posts: intake }))).toEqual({
      refused: 'not-stored',
    })
  })

  it('carries the store’s own refusal of a draft as the store gave it, and holds nothing', async () => {
    const refusal: StoreAnswer = { status: 'refused' }
    const intake = intakeAnswering(null, refusal)
    const answer = await h.submit(POST, SCOUT, h.stores({ posts: intake }))
    expect(answer).toEqual({ refused: 'store', answer: refusal })
    expect((answer as { answer: StoreAnswer }).answer).toBe(refusal)
    expect(intake.store).toHaveBeenCalledOnce()
    expect(intake.hold).not.toHaveBeenCalled()
  })

  it('lets a failure to store a draft through as it was, and neither retries nor holds', async () => {
    const failure = new Error('database down')
    const intake = intakeAnswering('13', failure)
    await expect(h.submit(POST, SCOUT, h.stores({ posts: intake }))).rejects.toBe(failure)
    expect(intake.store).toHaveBeenCalledOnce()
    expect(intake.hold).not.toHaveBeenCalled()
  })

  it('asks the store for a held draft, never a publish, whatever it answers', async () => {
    const intake = intakeAnswering(null, { status: 'stored', id: '7', published: false })
    await h.submit(POST, SCOUT, h.stores({ posts: intake }))
    expect(intake.store.mock.calls[0]?.[1]).toMatchObject({ publish: false })
  })
})
