import { describe, expect, it, vi } from 'vitest'

import { FILING } from '@/platform/lib/testing/suggestionsContractKit'
import { findWaiting } from '@/platform/payload/waitingSuggestions'
import { postSuggestionCases } from '@/platform/payload/testing/suggestionHarness'

import { postSuggestions } from './suggestions'

// A published item refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/*
 * The review desk's queue as the contract suite leaves it to each store (#2041), on real Payload
 * (in-memory SQLite) with an agent account as the caller: read a few at a time, after the last
 * item read, each item once though the drafts give it twice.
 */

const { harness, store, suggestion, stored, savedAtOneTime } = postSuggestionCases(postSuggestions)

describe('the queue waiting for review, read a few at a time', () => {
  const titles = (items: { title: string }[]) => items.map(({ title }) => title)
  const storedEach = async (ns: number[]) => {
    const { intake } = await store()
    const ids: string[] = []
    for (const n of ns) {
      const answer = await intake.store(suggestion(n), FILING)
      if (answer.status !== 'stored') throw new Error('not stored')
      ids.push(answer.id)
    }
    return ids
  }

  it('reads on past pages of live suggestions', async () => {
    const ids = await storedEach([1, 2, 3, 4])
    const { desk } = await store()
    for (const id of ids.slice(2))
      await desk.publish(id, { decision: 'Published.', approve: false })

    const waiting = await findWaiting(await harness().request(), 'posts', 1, 1)

    expect(titles(waiting)).toEqual([suggestion(2).title])
  })

  it('lists each suggestion once, though one is filed while the queue is read', async () => {
    await storedEach([1, 2, 3])
    const find = harness().payload.find.bind(harness().payload)
    let filed = false
    const spy = vi.spyOn(harness().payload, 'find').mockImplementation(async (args) => {
      const answer = await find(args)
      if (args.draft && !filed) {
        filed = true
        await storedEach([4])
      }
      return answer
    })

    const waiting = await findWaiting(await harness().request(), 'posts', 2, 1).finally(() =>
      spy.mockRestore(),
    )

    expect(filed).toBe(true)
    expect(titles(waiting)).toEqual([suggestion(3).title, suggestion(2).title])
  })

  it('lists a suggestion once, though two of its versions both count as the latest', async () => {
    const id = await stored(false)
    await savedAtOneTime(id, ['Tie A', 'Tie B'])
    const { desk } = await store()

    const waiting = await desk.waiting(10)

    expect(waiting.map((item) => item.id)).toEqual([id])
  })

  it('skips none, though one already read leaves the queue before the next page', async () => {
    const ids = await storedEach([1, 2, 3, 4])
    const { desk } = await store()
    const find = harness().payload.find.bind(harness().payload)
    let approved = false
    const spy = vi.spyOn(harness().payload, 'find').mockImplementation(async (args) => {
      const answer = await find(args)
      if (args.draft && !approved) {
        approved = true
        // The newest, already read in the first batch
        for (const id of ids.slice(3))
          await desk.publish(id, { decision: 'Published.', approve: true })
      }
      return answer
    })

    const waiting = await findWaiting(await harness().request(), 'posts', 3, 2).finally(() =>
      spy.mockRestore(),
    )

    expect(approved).toBe(true)
    expect(titles(waiting)).toEqual([3, 2, 1].map((n) => suggestion(n).title))
  })
})
