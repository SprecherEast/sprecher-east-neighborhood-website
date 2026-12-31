import { describe, expect, it } from 'vitest'

import type { RichTextValue } from '../content'
import type { ItemId } from '../itemId'
import type { SuggestedItem } from '../suggestions'
import { FILING, PUBLISHING, storedFirst, type SuggestionsHarness } from './suggestionsContractKit'

/*
 * The suggestion contract's third part (#2041): what a reviewer and the publisher read of a waiting
 * draft. The version it was read at, a publish or a take-back of that version alone, where it came
 * from, its body as Markdown, and the queue of suggestions waiting for review.
 */

export function describeReviewContract<
  Suggestion extends SuggestedItem,
  Draft extends { title: string; body: RichTextValue },
  Changes extends { title?: string },
>(harness: SuggestionsHarness<Suggestion, Draft, Changes>) {
  const withStored = () => storedFirst(harness)

  describe('the version a draft was read at', () => {
    it('stays the same while nothing is saved', async () => {
      const { store, id } = await withStored()

      const first = await store.desk.read(id)
      const again = await store.desk.read(id)

      expect(first?.state.latestVersion).toEqual(expect.any(String))
      expect(again?.state.latestVersion).toBe(first?.state.latestVersion)
    })

    it('changes with every save, whatever the save does', async () => {
      const { store, id } = await withStored()
      const versionNow = async () => (await store.desk.read(id))?.state.latestVersion
      const seen = [await versionNow()]

      await store.desk.saveDraft(id, harness.retitle('Edited'), {
        decision: 'Edited.',
        versionOnly: false,
      })
      seen.push(await versionNow())
      await store.desk.publish(id, { decision: 'Published.', approve: true })
      seen.push(await versionNow())
      await store.desk.saveDraft(id, harness.retitle('Revised'), {
        decision: 'Revision drafted.',
        versionOnly: true,
      })
      seen.push(await versionNow())
      await store.desk.takeBack(id, { decision: 'Taken back.' })
      seen.push(await versionNow())

      expect(seen.every((version) => typeof version === 'string')).toBe(true)
      expect(new Set(seen).size).toBe(seen.length)
    })
  })

  describe('publishing the version that was read', () => {
    it('publishes when the version named is still the latest', async () => {
      const { store, id } = await withStored()
      const version = (await store.desk.read(id))?.state.latestVersion ?? ''

      const answer = await store.desk.publish(id, {
        decision: 'Published.',
        approve: true,
        version,
      })

      expect(answer).toMatchObject({ status: 'saved' })
      expect((await store.desk.read(id))?.state.liveStatus).toBe('published')
    })

    it('answers stale, and publishes nothing, once a save came after it', async () => {
      const { store, id } = await withStored()
      const version = (await store.desk.read(id))?.state.latestVersion ?? ''
      await store.desk.saveDraft(id, harness.retitle('Edited'), {
        decision: 'Edited.',
        versionOnly: false,
      })
      const before = await store.desk.read(id)

      const answer = await store.desk.publish(id, {
        decision: 'Published.',
        approve: true,
        version,
      })

      expect(answer).toEqual({ status: 'stale' })
      expect(await store.desk.read(id)).toEqual(before)
    })
  })

  describe('taking back the version that was read (#1977)', () => {
    /** An item published as filed, and the version then live. */
    async function published() {
      const { store, id } = await withStored()
      await store.desk.publish(id, { decision: 'Published.', approve: true })
      return { store, id, version: (await store.desk.read(id))?.state.latestVersion ?? '' }
    }

    it('takes it back when the version named is still the latest', async () => {
      const { store, id, version } = await published()

      const answer = await store.desk.takeBack(id, { decision: 'Taken back.', version })

      expect(answer).toMatchObject({ status: 'saved' })
      expect((await store.desk.read(id))?.state.liveStatus).toBe('draft')
    })

    it('answers stale, and takes nothing back, once a save came after it', async () => {
      const { store, id, version } = await published()
      await store.desk.saveDraft(id, harness.retitle('Revised'), {
        decision: 'Revision drafted.',
        versionOnly: true,
      })
      const before = await store.desk.read(id)

      const answer = await store.desk.takeBack(id, { decision: 'Taken back.', version })

      expect(answer).toEqual({ status: 'stale' })
      expect(await store.desk.read(id)).toEqual(before)
    })
  })

  describe('where a draft came from', () => {
    it('names its source, the source’s id for it and the run that filed it', async () => {
      const { store, id } = await withStored()
      const { sourceName, sourceUrl, externalId } = harness.suggestion(1)

      const item = await store.desk.read(id)

      expect(item?.provenance).toEqual({
        sourceName,
        sourceUrl,
        externalId,
        agentRunId: FILING.agentRunId,
      })
    })
  })

  describe('the queue waiting for review', () => {
    it('lists only suggestions with nothing live, newest filed first, by their latest title', async () => {
      const store = await harness.create()
      const stored = async (n: number, filing: typeof FILING = FILING) => {
        const answer = await store.intake.store(harness.suggestion(n), filing)
        if (answer.status !== 'stored') throw new Error(`not stored: ${answer.status}`)
        return answer.id
      }
      const held = await stored(1)
      await stored(2, PUBLISHING)
      const publishedUnapproved = await stored(3)
      const takenBack = await stored(4)
      const edited = await stored(5)
      await store.desk.publish(publishedUnapproved, { decision: 'Published.', approve: false })
      // Still `suggested`, with a revision waiting, but live: not in the queue
      await store.desk.saveDraft(publishedUnapproved, harness.retitle('Revised'), {
        decision: 'Revision drafted.',
        versionOnly: true,
      })
      await store.desk.publish(takenBack, { decision: 'Published.', approve: true })
      await store.desk.takeBack(takenBack, { decision: 'Taken back.' })
      await store.desk.saveDraft(edited, harness.retitle('A better title'), {
        decision: 'Edited.',
        versionOnly: false,
      })

      expect(await store.desk.waiting(10)).toEqual([
        { id: edited, title: 'A better title' },
        { id: takenBack, title: harness.suggestion(4).title },
        { id: held, title: harness.suggestion(1).title },
      ])
    })

    it('lists at most the number asked for, and nothing for less than one or no finite number', async () => {
      const store = await harness.create()
      for (const n of [1, 2, 3]) await store.intake.store(harness.suggestion(n), FILING)

      const two = await store.desk.waiting(2)

      expect(two.map(({ title }) => title)).toEqual([
        harness.suggestion(3).title,
        harness.suggestion(2).title,
      ])
      expect(await store.desk.waiting(0)).toEqual([])
      expect(await store.desk.waiting(-1)).toEqual([])
      expect(await store.desk.waiting(Number.NaN)).toEqual([])
      expect(await store.desk.waiting(Number.POSITIVE_INFINITY)).toEqual([])
    })

    it('reads past the newest suggestions when they are live', async () => {
      const store = await harness.create()
      const ids: ItemId[] = []
      for (const n of [1, 2, 3]) {
        const answer = await store.intake.store(harness.suggestion(n), FILING)
        if (answer.status !== 'stored') throw new Error(`not stored: ${answer.status}`)
        ids.push(answer.id)
      }
      // Live but still `suggested`: not in the queue
      await store.desk.publish(ids[2], { decision: 'Published.', approve: false })

      expect(await store.desk.waiting(1)).toEqual([
        { id: ids[1], title: harness.suggestion(2).title },
      ])
    })

    it('reads past several live suggestions in a row', async () => {
      const store = await harness.create()
      const ids: ItemId[] = []
      for (const n of [1, 2, 3, 4, 5]) {
        const answer = await store.intake.store(harness.suggestion(n), FILING)
        if (answer.status !== 'stored') throw new Error(`not stored: ${answer.status}`)
        ids.push(answer.id)
      }
      for (const id of ids.slice(2)) {
        await store.desk.publish(id, { decision: 'Published.', approve: false })
      }

      expect(await store.desk.waiting(2)).toEqual([
        { id: ids[1], title: harness.suggestion(2).title },
        { id: ids[0], title: harness.suggestion(1).title },
      ])
    })

    it('is empty when nothing waits', async () => {
      const store = await harness.create()

      expect(await store.desk.waiting(5)).toEqual([])
    })
  })

  describe('a body as Markdown', () => {
    it('writes the body it read back to the same Markdown, charts, tabs and timelines included', async () => {
      const store = await harness.create()
      const reading = await store.intake.readBody(harness.markdown.rich)
      if (!reading.ok) throw new Error('the rich Markdown was not read')
      const answer = await store.intake.store(
        { ...harness.suggestion(1), body: reading.body },
        FILING,
      )
      if (answer.status !== 'stored') throw new Error(`not stored: ${answer.status}`)

      const item = await store.desk.read(answer.id)
      if (!item) throw new Error('not read')
      const markdown = await store.desk.markdownOf(item.draft.body)

      expect(markdown).toBe(harness.markdown.rich)
    })
  })
}
