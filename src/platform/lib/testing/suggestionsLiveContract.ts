import { describe, expect, it } from 'vitest'

import { lastDecision, TAKEN_BACK_UNREVIEWED } from '../decisionRecord'
import type { SuggestedItem } from '../suggestions'
import { storedFirst, type SuggestionsHarness } from './suggestionsContractKit'

/*
 * The suggestion contract's part on a publish that named a version (#1976): `confirmLive` asks the
 * history which version that publish put live. Each case publishes without naming one, so the
 * publish writes onto whatever is latest, as Payload does when a save lands in between.
 */

export function describeLiveContract<
  Suggestion extends SuggestedItem,
  Draft extends { title: string },
  Changes extends { title?: string },
>(harness: SuggestionsHarness<Suggestion, Draft, Changes>) {
  /** A stored suggestion, and the version a reviewer read of it. */
  async function reviewed() {
    const { store, id } = await storedFirst(harness)
    const version = (await store.desk.read(id))?.state.latestVersion
    if (!version) throw new Error('no version')
    return { store, id, version, desk: store.desk }
  }
  const PUBLISHED = { decision: 'Published by the publisher.', approve: true }

  describe('which version a publish put live', () => {
    it('confirms a publish that went live from the version named', async () => {
      const { store, id, version, desk } = await reviewed()
      await desk.publish(id, { ...PUBLISHED, version })

      expect(await desk.confirmLive(id, { ...PUBLISHED, version })).toEqual({
        status: 'confirmed',
      })
      expect((await desk.read(id))?.state.liveStatus).toBe('published')
      expect(await store.published.among([id])).toHaveLength(1)
    })

    it('takes the item back, stale, when another version went live', async () => {
      const { store, id, version, desk } = await reviewed()
      await desk.saveDraft(id, harness.retitle('Saved meanwhile'), {
        decision: 'Saved.',
        versionOnly: false,
      })
      await desk.publish(id, PUBLISHED)

      expect(await desk.confirmLive(id, { ...PUBLISHED, version })).toEqual({ status: 'stale' })
      const item = await desk.read(id)
      expect(item?.state).toMatchObject({ liveStatus: 'draft', moderationStatus: 'suggested' })
      expect(lastDecision(item?.state.publishDecision)).toBe(TAKEN_BACK_UNREVIEWED)
      expect(await store.published.among([id])).toEqual([])
    })

    it('leaves live, stale, a version someone published just before', async () => {
      const { store, id, version, desk } = await reviewed()
      await desk.publish(id, { decision: 'Published by staff.', approve: true })
      await desk.publish(id, PUBLISHED)

      expect(await desk.confirmLive(id, { ...PUBLISHED, version })).toEqual({ status: 'stale' })
      const item = await desk.read(id)
      expect(item?.state.liveStatus).toBe('published')
      expect(lastDecision(item?.state.publishDecision)).toBe(PUBLISHED.decision)
      expect(await store.published.among([id])).toHaveLength(1)
    })

    it('can’t tell, and changes nothing, when the history shows no such publish', async () => {
      const { id, version, desk } = await reviewed()
      await desk.publish(id, { decision: 'Published on request.', approve: true })

      expect(await desk.confirmLive(id, { ...PUBLISHED, version })).toEqual({
        status: 'liveUnreviewed',
      })
      expect((await desk.read(id))?.state.liveStatus).toBe('published')
    })

    it('answers stale for an id the store never gave', async () => {
      const { version, desk } = await reviewed()

      expect(await desk.confirmLive('no-such-id', { ...PUBLISHED, version })).toEqual({
        status: 'stale',
      })
    })
  })
}
