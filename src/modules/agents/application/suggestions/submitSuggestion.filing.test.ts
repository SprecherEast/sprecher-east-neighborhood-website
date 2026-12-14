import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Filing, ItemId, StoreAnswer, SuggestedItem } from '@/platform/lib'

import { describeDecision, HOLD } from '../../domain/publishRule'
import { EVENT, type Harness, harness, POST, SCOUT } from '../../testing/submitHarness'

/*
 * Filing a suggestion once it is built and decided (#1933), on the fakes: what the store answers,
 * the race with another call, and each way a publish attempt that is refused or fails leaves one
 * held draft, with the warning it logs. Here an intake answers each call as the test says; the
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

const held = (reason: string) => describeDecision({ publish: false, reasons: [reason] })
const STORED = (id: string): StoreAnswer => ({ status: 'stored', id, published: false })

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
    h.settings.read.mockResolvedValue({ switchOn: false, categories: [] })
    const refusal: StoreAnswer = { status: 'refused' }
    const intake = intakeAnswering(null, refusal)
    const answer = await h.submit(POST, SCOUT, h.stores({ posts: intake }))
    expect(answer).toEqual({ refused: 'store', answer: refusal })
    expect((answer as { answer: StoreAnswer }).answer).toBe(refusal)
    expect(intake.store).toHaveBeenCalledOnce()
    expect(intake.hold).not.toHaveBeenCalled()
    expect(h.log).not.toHaveBeenCalled()
  })

  it('lets a failure to store a draft through as it was', async () => {
    h.settings.read.mockResolvedValue({ switchOn: false, categories: [] })
    const failure = new Error('database down')
    const intake = intakeAnswering(null, failure)
    await expect(h.submit(POST, SCOUT, h.stores({ posts: intake }))).rejects.toBe(failure)
    expect(intake.store).toHaveBeenCalledOnce()
    expect(h.log).not.toHaveBeenCalled()
  })
})

describe('8. a publish attempt that is refused or fails leaves one held draft', () => {
  it('answers duplicate, never a held copy, when the publish meets a stored item', async () => {
    const intake = intakeAnswering(null, { status: 'duplicate' })
    intake.findStored.mockResolvedValueOnce(null).mockResolvedValueOnce('5')
    expect(await h.submit(POST, SCOUT, h.stores({ posts: intake }))).toEqual({
      status: 'duplicate',
      id: '5',
    })
    expect(intake.store).toHaveBeenCalledOnce()
    expect(h.log).not.toHaveBeenCalled()
  })

  it('stores the held draft when the store’s checks refuse the publish, and logs the refusal', async () => {
    const refusal: StoreAnswer = { status: 'refused' }
    const intake = intakeAnswering(null, refusal, STORED('11'))
    expect(await h.submit(POST, SCOUT, h.stores({ posts: intake }))).toEqual({
      status: 'created',
      id: '11',
      published: false,
    })
    expect(intake.store.mock.calls[0]?.[1]).toMatchObject({ publish: true })
    expect(intake.findStored).toHaveBeenNthCalledWith(2, { externalId: POST.externalId })
    expect(intake.store).toHaveBeenLastCalledWith(expect.anything(), {
      publish: false,
      decision: held(HOLD.checks),
      agentRunId: 'scout-1',
      sourceRunId: null,
    })
    expect(h.log).toHaveBeenCalledExactlyOnceWith(POST.externalId, { refused: refusal })
  })

  it('stores the held draft when the publish attempt throws, and logs what it threw', async () => {
    const failure = new TypeError('a hook broke')
    const intake = intakeAnswering(null, failure, STORED('12'))
    expect(await h.submit(POST, SCOUT, h.stores({ posts: intake }))).toEqual({
      status: 'created',
      id: '12',
      published: false,
    })
    expect(intake.store).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ publish: false, decision: held(HOLD.failed) }),
    )
    expect(h.log).toHaveBeenCalledExactlyOnceWith(POST.externalId, { thrown: failure })
  })

  it('answers the held draft unpublished, whatever the store says it stored', async () => {
    const intake = intakeAnswering(null, new Error('a hook broke'), {
      status: 'stored',
      id: '15',
      published: true,
    })
    expect(await h.submit(POST, SCOUT, h.stores({ posts: intake }))).toEqual({
      status: 'created',
      id: '15',
      published: false,
    })
  })

  it('sets back the item a failed attempt stored anyway, and never stores it twice', async () => {
    const intake = intakeAnswering('13', new Error('a step after saving failed'))
    expect(await h.submit(POST, SCOUT, h.stores({ posts: intake }))).toEqual({
      status: 'created',
      id: '13',
      published: false,
    })
    expect(intake.hold).toHaveBeenCalledExactlyOnceWith('13', held(HOLD.failed))
    expect(intake.store).toHaveBeenCalledOnce()
  })

  it('answers duplicate, by the race check, when the held draft meets another stored item', async () => {
    const intake = intakeAnswering(null, new Error('a hook broke'), { status: 'duplicate' })
    intake.findStored
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('16')
    expect(await h.submit(POST, SCOUT, h.stores({ posts: intake }))).toEqual({
      status: 'duplicate',
      id: '16',
    })
    expect(intake.hold).not.toHaveBeenCalled()
  })

  it('carries the store’s refusal of the held draft as the store gave it', async () => {
    const refusal: StoreAnswer = { status: 'refused' }
    const intake = intakeAnswering(null, new Error('a hook broke'), refusal)
    const answer = await h.submit(POST, SCOUT, h.stores({ posts: intake }))
    expect((answer as { answer: StoreAnswer }).answer).toBe(refusal)
    expect(answer).toEqual({ refused: 'store', answer: refusal })
  })

  it('lets a failure to set the stored item back reach the caller', async () => {
    const intake = intakeAnswering('14', new Error('a hook broke'))
    intake.hold.mockRejectedValue(new Error('hold failed'))
    await expect(h.submit(POST, SCOUT, h.stores({ posts: intake }))).rejects.toThrow('hold failed')
    expect(intake.store).toHaveBeenCalledOnce()
  })

  it('stores the held draft of an event through Events’s intake', async () => {
    const intake = intakeAnswering(null, new Error('a hook broke'), STORED('17'))
    const answer = await h.submit(EVENT, SCOUT, h.stores({ events: intake }))
    expect(answer).toEqual({ status: 'created', id: '17', published: false })
    expect(intake.store.mock.calls[1]?.[0]).toMatchObject({ venue: 'Reindahl Park' })
  })
})
