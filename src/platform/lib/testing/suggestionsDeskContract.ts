import { describe, expect, it } from 'vitest'

import { lastDecision } from '../decisionRecord'
import type { SuggestedItem } from '../suggestions'
import { FILING, PUBLISHING, storedFirst, type SuggestionsHarness } from './suggestionsContractKit'

/* The suggestion contract's second part (#1870): an item the owner names, and the run log. */

export function describeDeskContract<
  Suggestion extends SuggestedItem,
  Draft extends { title: string },
  Changes extends { title?: string },
>(harness: SuggestionsHarness<Suggestion, Draft, Changes>) {
  const withStored = (filing: typeof FILING = FILING) => storedFirst(harness, filing)

  describe('an item the owner names', () => {
    it('reads as nothing, and refuses every save, for an id the store never gave', async () => {
      const store = await harness.create()
      const how = { decision: 'Decided.' }

      expect(await store.desk.read('no-such-id')).toBeNull()
      expect(await store.desk.publish('no-such-id', { ...how, approve: true })).toEqual({
        status: 'refused',
      })
      expect(await store.desk.takeBack('no-such-id', how)).toEqual({ status: 'refused' })
      expect(
        await store.desk.saveDraft('no-such-id', harness.retitle('New'), {
          ...how,
          versionOnly: false,
        }),
      ).toEqual({ status: 'refused' })
    })

    it('reads the version before the latest only once there is one', async () => {
      const { store, id } = await withStored()
      const held = await store.desk.read(id)

      await store.desk.publish(id, { decision: 'Published on request.', approve: true })
      const published = await store.desk.read(id)

      expect(held?.state).toMatchObject({ previousVersionKnown: false, previousDecision: null })
      expect(published?.state).toMatchObject({
        previousVersionKnown: true,
        previousDecision: FILING.decision,
      })
    })

    it('makes the latest draft live on publish, approved, with the decision and the run it was reviewed from', async () => {
      const { store, id } = await withStored()

      const answer = await store.desk.publish(id, {
        decision: 'Published on request.',
        approve: true,
        sourceRunId: 'run-9',
      })
      const item = await store.desk.read(id)

      expect(answer).toEqual({
        status: 'saved',
        slug: harness.suggestion(1).slug,
        refreshed: true,
      })
      expect(item?.state).toMatchObject({
        liveStatus: 'published',
        latestStatus: 'published',
        moderationStatus: 'approved',
      })
      expect(lastDecision(item?.state.publishDecision)).toBe('Published on request.')
      expect(await store.published.fromRuns(['run-9'])).toEqual([
        expect.objectContaining({ id, agentRunId: 'run-1', sourceRunId: 'run-9' }),
      ])
    })

    it('keeps the review status on publish when it is not approving', async () => {
      const { store, id } = await withStored()

      await store.desk.publish(id, { decision: 'Revision published.', approve: false })

      expect((await store.desk.read(id))?.state).toMatchObject({
        liveStatus: 'published',
        moderationStatus: 'suggested',
      })
    })

    it('returns a published item to the review queue on take back', async () => {
      const store = await harness.create()
      const answer = await store.intake.store(harness.suggestion(1), PUBLISHING)
      if (answer.status !== 'stored') throw new Error('not stored')

      const taken = await store.desk.takeBack(answer.id, { decision: 'Taken back.' })
      const item = await store.desk.read(answer.id)

      expect(taken).toMatchObject({ status: 'saved', refreshed: true })
      expect(item?.state).toMatchObject({
        liveStatus: 'draft',
        latestStatus: 'draft',
        moderationStatus: 'suggested',
      })
      expect(lastDecision(item?.state.publishDecision)).toBe('Taken back.')
      expect(await store.published.among([answer.id])).toEqual([])
    })

    it('saves changes to a held draft', async () => {
      const { store, id } = await withStored()

      const answer = await store.desk.saveDraft(id, harness.retitle('A better title'), {
        decision: 'Edited.',
        versionOnly: false,
      })
      const item = await store.desk.read(id)

      expect(answer).toMatchObject({ status: 'saved', refreshed: true })
      expect(item?.draft.title).toBe('A better title')
      // Nothing is live to differ from
      expect(item?.differsFromLive).toBeNull()
      expect(lastDecision(item?.state.publishDecision)).toBe('Edited.')
    })

    it('saves over the version named only while it is the latest (#2208)', async () => {
      const { store, id } = await withStored()
      const version = (await store.desk.read(id))?.state.latestVersion ?? ''
      const how = { decision: 'Edited.', versionOnly: false, version }

      const first = await store.desk.saveDraft(id, harness.retitle('Edited'), how)
      const before = await store.desk.read(id)
      const second = await store.desk.saveDraft(id, harness.retitle('Edited late'), how)

      expect(first).toMatchObject({ status: 'saved' })
      expect(second).toEqual({ status: 'stale' })
      expect(await store.desk.read(id)).toEqual(before)
    })

    it('refuses a full save on a live item and changes nothing', async () => {
      const store = await harness.create()
      const suggestion = harness.suggestion(1)
      const answer = await store.intake.store(suggestion, PUBLISHING)
      if (answer.status !== 'stored') throw new Error('not stored')
      const full = { decision: 'Edited.', versionOnly: false }

      const live = await store.desk.saveDraft(answer.id, harness.retitle('Changed live'), full)
      await store.desk.saveDraft(answer.id, harness.retitle('A revision'), {
        decision: 'Revision drafted.',
        versionOnly: true,
      })
      const waiting = await store.desk.saveDraft(answer.id, harness.retitle('Changed again'), full)
      const item = await store.desk.read(answer.id)

      expect(live).toEqual({ status: 'refused' })
      expect(waiting).toEqual({ status: 'refused' })
      expect(item?.state).toMatchObject({
        liveStatus: 'published',
        title: 'A revision',
        liveTitle: suggestion.title,
      })
      expect(lastDecision(item?.state.publishDecision)).toBe('Revision drafted.')
      expect(await store.published.among([answer.id])).toEqual([
        { id: answer.id, title: suggestion.title },
      ])
    })

    it('leaves the live version as it was when it saves a version only', async () => {
      const store = await harness.create()
      const suggestion = harness.suggestion(1)
      const answer = await store.intake.store(suggestion, PUBLISHING)
      if (answer.status !== 'stored') throw new Error('not stored')

      await store.desk.saveDraft(answer.id, harness.retitle('A revised title'), {
        decision: 'Revision drafted.',
        versionOnly: true,
      })
      const item = await store.desk.read(answer.id)

      expect(item?.draft.title).toBe('A revised title')
      expect(item?.state).toMatchObject({
        liveStatus: 'published',
        latestStatus: 'draft',
        title: 'A revised title',
        liveTitle: suggestion.title,
      })
      expect(item?.differsFromLive).toEqual(['title'])
      // Visitors still read the old title
      expect(await store.published.among([answer.id])).toEqual([
        { id: answer.id, title: suggestion.title },
      ])

      await store.desk.publish(answer.id, { decision: 'Revision published.', approve: false })

      expect(await store.published.among([answer.id])).toEqual([
        { id: answer.id, title: 'A revised title' },
      ])
      expect((await store.desk.read(answer.id))?.differsFromLive).toEqual([])
    })
  })

  describe('the run log', () => {
    it('lists published items only, by either run, and says which ids are published', async () => {
      const store = await harness.create()
      const stored = async (n: number, filing: typeof FILING) => {
        const answer = await store.intake.store(harness.suggestion(n), filing)
        if (answer.status !== 'stored') throw new Error('not stored')
        return answer.id
      }
      const live = await stored(1, { ...PUBLISHING, agentRunId: 'run-a' })
      const reviewed = await stored(2, { ...FILING, agentRunId: 'run-b' })
      const held = await stored(3, { ...FILING, agentRunId: 'run-a' })
      await store.desk.publish(reviewed, {
        decision: 'Published.',
        approve: true,
        sourceRunId: 'run-c',
      })

      const byRun = await store.published.fromRuns(['run-a', 'run-c'])

      expect(byRun.map(({ id }) => id).sort()).toEqual([live, reviewed].sort())
      expect(byRun).toContainEqual({
        id: reviewed,
        title: harness.suggestion(2).title,
        agentRunId: 'run-b',
        sourceRunId: 'run-c',
      })
      expect(
        (await store.published.among([live, reviewed, held, 'no-such-id']))
          .map(({ id }) => id)
          .sort(),
      ).toEqual([live, reviewed].sort())
      expect(await store.published.fromRuns([])).toEqual([])
      expect(await store.published.among([])).toEqual([])
    })
  })
}
