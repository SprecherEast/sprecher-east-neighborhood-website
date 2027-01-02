import { beforeAll, describe, expect, it } from 'vitest'

import type { FollowUpStore } from '../domain/followUpPorts'
import type { FollowUpItem, NewFollowUp, TimelineFollowUp } from '../domain/followUps'

/*
 * The follow-ups' storage contract (#2284): one suite, run against every store of them, so the
 * in-memory fake the use cases' tests rely on behaves as the real store does. A follow-up reads back
 * as added, with its item's title and path only while that is published; a handled one is no longer
 * open and still known to its timeline and its item; a look changes only what it names; and an id
 * the store never gave names nothing. Runners: `testing/inMemoryFollowUps.test.ts` (the fake) and
 * `data/followUps/followUpStore.payload.test.ts` (Payload, on an in-memory database).
 */

/** A store under test, and the items it knows. */
export type FollowUpsFixture = {
  store: FollowUpStore
  /** A published post titled `Road work`, at `/posts/road-work`. */
  post: FollowUpItem
  /** An event no visitor can read. */
  hiddenEvent: FollowUpItem
}

const LOOKED = '2027-01-12T15:00:00.000Z'

const rates = (extra: Partial<NewFollowUp> = {}): NewFollowUp => ({
  check: 'Are the 2028 rates out?',
  lookAt: 'https://city.example/rates',
  nextLook: '2027-12-01',
  expected: 'Early December',
  item: null,
  note: null,
  ...extra,
})

/** Runs the contract against the store `setup` gives. */
export function describeFollowUpsContract(name: string, setup: () => Promise<FollowUpsFixture>) {
  describe(`the follow-ups list: ${name}`, () => {
    let f: FollowUpsFixture
    beforeAll(async () => {
      f = await setup()
    }, 60_000)

    const openOne = async (id: string) => (await f.store.open()).find((each) => each.id === id)

    it('reads one back as added, with what a visitor sees of its item', async () => {
      const id = await f.store.add(rates({ item: f.post, note: 'Out by Dec 10 last year.' }))
      expect(await openOne(id)).toEqual({
        ...rates({ note: 'Out by Dec 10 last year.' }),
        id,
        item: { ...f.post, title: 'Road work', path: '/posts/road-work' },
        milestone: null,
        lastDay: null,
        lastLookedAt: null,
      })
    })

    it('never gives the title or path of an item no visitor can read', async () => {
      const id = await f.store.add(rates({ item: f.hiddenEvent }))
      expect((await openOne(id))?.item).toEqual({ ...f.hiddenEvent, title: null, path: null })
    })

    it('keeps a look, changing only what it names', async () => {
      const id = await f.store.add(rates({ item: f.post }))
      await f.store.look(id, { nextLook: '2027-12-08', note: 'Not yet.' }, LOOKED)
      expect(await openOne(id)).toMatchObject({
        check: 'Are the 2028 rates out?',
        expected: 'Early December',
        nextLook: '2027-12-08',
        note: 'Not yet.',
        lastLookedAt: LOOKED,
      })
    })

    it('takes a handled one off the open list, and keeps it', async () => {
      const id = await f.store.add(rates())
      await f.store.look(id, { status: 'handled' }, LOOKED)
      expect(await openOne(id)).toBeUndefined()
      expect(await f.store.exists(id)).toBe(true)
    })

    it('knows each timeline’s own by its milestone, a handled one too', async () => {
      const own: TimelineFollowUp = { ...rates(), milestone: 'posts|1|dec|rates', lastDay: null }
      const id = await f.store.add(own)
      await f.store.add(rates())
      await f.store.look(id, { status: 'handled' }, LOOKED)
      const facts = { lookAt: own.lookAt, lastDay: null }
      expect(await f.store.ofTimelines()).toEqual([{ id, milestone: own.milestone, ...facts }])

      // Corrected from its milestone, which is no look at it
      const corrected = { lookAt: 'https://city.example/rates-2028', lastDay: '2027-12-31' }
      await f.store.look(id, { status: 'open' }, LOOKED)
      await f.store.correct(id, corrected)
      expect(await openOne(id)).toMatchObject({ ...corrected, lastLookedAt: LOOKED })
    })

    it('finds every follow-up of an item, handled ones too, and no other item’s', async () => {
      const item = { collection: 'pages', id: f.post.id } as const
      const before = await f.store.ofItem(f.hiddenEvent)
      const mine = [
        await f.store.add(rates({ item: f.hiddenEvent, check: 'One' })),
        await f.store.add(rates({ item: f.hiddenEvent, check: 'Two' })),
      ]
      await f.store.look(mine[1] ?? '', { status: 'handled' }, LOOKED)
      expect((await f.store.ofItem(f.hiddenEvent)).sort()).toEqual([...before, ...mine].sort())
      // The same id in another content type is another item
      expect(await f.store.ofItem(item)).toEqual([])
    })

    it('removes those named and no other', async () => {
      const [gone, kept] = [await f.store.add(rates()), await f.store.add(rates())]
      await f.store.remove([gone])
      // One already gone stops nothing
      await f.store.remove([gone, await f.store.add(rates({ check: 'Three' }))])
      expect(await f.store.exists(gone)).toBe(false)
      expect(await f.store.exists(kept)).toBe(true)
    })

    it('knows what is published, and that an id it never gave names nothing', async () => {
      expect(await f.store.isPublished(f.post)).toBe(true)
      expect(await f.store.isPublished(f.hiddenEvent)).toBe(false)
      for (const id of ['987654', 'not-an-id']) {
        expect(await f.store.isPublished({ collection: 'posts', id })).toBe(false)
        expect(await f.store.exists(id)).toBe(false)
        expect(await f.store.ofItem({ collection: 'posts', id })).toEqual([])
      }
    })
  })
}
