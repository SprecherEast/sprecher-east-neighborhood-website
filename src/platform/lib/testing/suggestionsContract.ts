import { describe, expect, it } from 'vitest'

import type { SuggestedItem, Suggestions } from '../suggestions'

/*
 * The suggestion contract (decision 0026 §3.2, #1870): one suite, run against every store that
 * files suggestions, so the in-memory fake behaves as the real one does. No case names the store
 * it runs on. Runners: `inMemorySuggestions.test.ts` (the fake).
 */

/** A store under test, and the items to put in it. */
export type SuggestionsHarness<
  Suggestion extends SuggestedItem,
  Draft extends { title: string },
  Changes extends { title?: string },
> = {
  /** A new, empty store. */
  create(): Promise<Suggestions<Suggestion, Draft, Changes>>
  /** The nth suggestion: each has its own source id, fingerprint and title. */
  suggestion(n: number): Suggestion
  /** A suggestion the store's own checks refuse. */
  refusable(n: number): Suggestion
  /** A change to a draft that gives it this title. */
  retitle(title: string): Changes
  /** Markdown the store reads, and Markdown it can't. */
  markdown: { readable: string; unreadable: string }
}

const FILING = {
  publish: false,
  decision: 'Held for review.',
  agentRunId: 'run-1',
  sourceRunId: null,
}
const PUBLISHING = { ...FILING, publish: true, decision: 'Published by the rule.' }

const lastLine = (record: string | null) => (record ?? '').trimEnd().split('\n').at(-1)

/** Runs the contract against the store `harness` makes. */
export function describeSuggestionsContract<
  Suggestion extends SuggestedItem,
  Draft extends { title: string },
  Changes extends { title?: string },
>(name: string, harness: SuggestionsHarness<Suggestion, Draft, Changes>) {
  /** A store holding the first suggestion, filed as `filing`, and its id. */
  async function withStored(filing: typeof FILING = FILING) {
    const store = await harness.create()
    const answer = await store.intake.store(harness.suggestion(1), filing)
    if (answer.status !== 'stored') throw new Error(`not stored: ${answer.status}`)
    return { store, id: answer.id, answer }
  }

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
        expect(lastLine(item?.state.publishDecision ?? null)).toBe('Held: a step failed.')
        expect(await store.published.among([answer.id])).toEqual([])
      })

      it('rejects for an id the store never gave', async () => {
        const store = await harness.create()

        await expect(store.intake.hold('no-such-id', 'Held.')).rejects.toThrow()
      })
    })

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
        expect(lastLine(item?.state.publishDecision ?? null)).toBe('Published on request.')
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
        expect(lastLine(item?.state.publishDecision ?? null)).toBe('Taken back.')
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
        expect(lastLine(item?.state.publishDecision ?? null)).toBe('Edited.')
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
        // Visitors still read the old title
        expect(await store.published.among([answer.id])).toEqual([
          { id: answer.id, title: suggestion.title },
        ])

        await store.desk.publish(answer.id, { decision: 'Revision published.', approve: false })

        expect(await store.published.among([answer.id])).toEqual([
          { id: answer.id, title: 'A revised title' },
        ])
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
  })
}
