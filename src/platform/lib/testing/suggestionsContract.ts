import { describe, expect, it } from 'vitest'

import type { RichTextValue } from '../content'
import { lastDecision } from '../decisionRecord'
import type { SuggestedItem } from '../suggestions'
import { FILING, PUBLISHING, storedFirst, type SuggestionsHarness } from './suggestionsContractKit'
import { describeDeskContract } from './suggestionsDeskContract'
import { describeReviewContract } from './suggestionsReviewContract'

/*
 * The suggestion contract (decision 0026 §3.2, #1870): one suite, run against every store that
 * files suggestions, so the in-memory fake behaves as the real one does. No case names the store
 * it runs on. Runners: `inMemorySuggestions.test.ts` (the fake), and on Payload the Events and News
 * bindings' `cms/suggestions.payload.test.ts`.
 */

/** Runs the contract against the store `harness` makes. */
export function describeSuggestionsContract<
  Suggestion extends SuggestedItem,
  Draft extends { title: string; body: RichTextValue },
  Changes extends { title?: string },
>(name: string, harness: SuggestionsHarness<Suggestion, Draft, Changes>) {
  const withStored = (filing: typeof FILING = FILING) => storedFirst(harness, filing)

  describe(`the suggestion contract: ${name}`, () => {
    describe('reading a body', () => {
      it('reads Markdown to a body', async () => {
        const { intake } = await harness.create()

        const reading = await intake.readBody(harness.markdown.readable)

        expect(reading.ok).toBe(true)
      })

      it('gives the problems found, and no body, for Markdown it cannot read', async () => {
        const { intake } = await harness.create()

        const reading = await intake.readBody(harness.markdown.unreadable)

        expect(reading.ok).toBe(false)
        if (reading.ok) return
        expect(reading.problems.refused.length + reading.problems.unread.length).toBeGreaterThan(0)
      })
    })

    describe('storing a suggestion', () => {
      it('finds a stored suggestion again by its source id and by its fingerprint', async () => {
        const { store, id } = await withStored()
        const { externalId, contentHash } = harness.suggestion(1)

        expect(await store.intake.findStored({ externalId })).toBe(id)
        expect(await store.intake.findStored({ externalId: 'other:id', contentHash })).toBe(id)
      })

      it('finds nothing for a source id or fingerprint it does not hold', async () => {
        const { store } = await withStored()
        const other = harness.suggestion(2)

        expect(await store.intake.findStored({ externalId: other.externalId })).toBeNull()
        expect(
          await store.intake.findStored({
            externalId: other.externalId,
            contentHash: other.contentHash,
          }),
        ).toBeNull()
      })

      it('matches a fingerprint only when one is given', async () => {
        const { store } = await withStored()
        const { contentHash } = harness.suggestion(1)

        expect(await store.intake.findStored({ externalId: 'other:id' })).toBeNull()
        expect(
          await store.intake.findStored({ externalId: 'other:id', contentHash }),
        ).not.toBeNull()
      })

      it('answers duplicate for a second suggestion with the same source id or fingerprint', async () => {
        const { store, id } = await withStored()
        const first = harness.suggestion(1)
        const second = harness.suggestion(2)

        const sameSource = await store.intake.store(
          { ...second, externalId: first.externalId },
          PUBLISHING,
        )
        const sameFingerprint = await store.intake.store(
          { ...second, contentHash: first.contentHash },
          PUBLISHING,
        )

        expect(sameSource).toEqual({ status: 'duplicate' })
        expect(sameFingerprint).toEqual({ status: 'duplicate' })
        // Nothing was stored twice or changed
        expect(await store.intake.findStored({ externalId: second.externalId })).toBeNull()
        expect((await store.desk.read(id))?.state.moderationStatus).toBe('suggested')
      })

      it('answers refused, and stores nothing, when its own checks refuse the suggestion', async () => {
        const store = await harness.create()
        const refusable = harness.refusable(1)

        const answer = await store.intake.store(refusable, PUBLISHING)

        expect(answer).toEqual({ status: 'refused' })
        expect(await store.intake.findStored({ externalId: refusable.externalId })).toBeNull()
      })

      it('holds a suggestion filed with publish false: not live, waiting for review, with the decision', async () => {
        const { store, id, answer } = await withStored()

        const item = await store.desk.read(id)

        expect(answer).toEqual({ status: 'stored', id, published: false })
        expect(item?.state).toMatchObject({
          liveStatus: 'draft',
          moderationStatus: 'suggested',
          publishDecision: FILING.decision,
        })
        expect(await store.published.among([id])).toEqual([])
        expect(await store.published.fromRuns(['run-1'])).toEqual([])
      })

      it('publishes and approves a suggestion filed with publish true, and records the decision and the runs', async () => {
        const store = await harness.create()
        const suggestion = harness.suggestion(1)

        const answer = await store.intake.store(suggestion, { ...PUBLISHING, sourceRunId: 'run-0' })
        if (answer.status !== 'stored') throw new Error('not stored')
        const item = await store.desk.read(answer.id)

        // The answer says what was stored
        expect(answer.published).toBe(true)
        expect(item?.state).toMatchObject({
          liveStatus: 'published',
          moderationStatus: 'approved',
          publishDecision: PUBLISHING.decision,
        })
        expect(item?.slug).toBe(suggestion.slug)
        expect(await store.published.fromRuns(['run-1'])).toEqual([
          { id: answer.id, title: suggestion.title, agentRunId: 'run-1', sourceRunId: 'run-0' },
        ])
      })

      it('gives the item the title, card text and categories it was suggested with', async () => {
        const { store, id } = await withStored()
        const suggestion = harness.suggestion(1)

        const item = await store.desk.read(id)

        expect(item?.draft).toMatchObject({ title: suggestion.title, summary: suggestion.summary })
        expect(item?.draft).toMatchObject({ categoryIds: suggestion.categoryIds })
      })
    })

    describe('holding a stored item', () => {
      it('unpublishes it and records the reason', async () => {
        const store = await harness.create()
        const answer = await store.intake.store(harness.suggestion(1), PUBLISHING)
        if (answer.status !== 'stored') throw new Error('not stored')

        await store.intake.hold(answer.id, 'Held: a step failed.')
        const item = await store.desk.read(answer.id)

        expect(item?.state).toMatchObject({
          liveStatus: 'draft',
          latestStatus: 'draft',
          moderationStatus: 'suggested',
        })
        expect(lastDecision(item?.state.publishDecision)).toBe('Held: a step failed.')
        expect(await store.published.among([answer.id])).toEqual([])
      })

      it('replaces the decision record with the reason', async () => {
        const store = await harness.create()
        const answer = await store.intake.store(harness.suggestion(1), PUBLISHING)
        if (answer.status !== 'stored') throw new Error('not stored')

        await store.intake.hold(answer.id, 'Held: a step failed.')
        const item = await store.desk.read(answer.id)

        expect(item?.state.publishDecision).toBe('Held: a step failed.')
      })

      it('rejects for an id the store never gave', async () => {
        const store = await harness.create()

        await expect(store.intake.hold('no-such-id', 'Held.')).rejects.toThrow()
      })
    })

    describeDeskContract(harness)
    describeReviewContract(harness)
  })
}
