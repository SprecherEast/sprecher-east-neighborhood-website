import { describe, expect, it } from 'vitest'

import type { SuggestedEvent, SuggestedItem } from '../suggestions'
import {
  inMemoryEventSuggestions,
  inMemoryPostSuggestions,
  postDraftOf,
} from './inMemorySuggestions'
import { describeSuggestionsContract } from './suggestionsContract'

const body = { markdown: 'Text.' } as unknown as SuggestedItem['body']

/** The nth suggestion: its own source id, fingerprint, slug and title. */
const suggestion = (n: number): SuggestedItem => ({
  title: `Suggestion ${n}`,
  slug: `suggestion-${n}`,
  summary: `Summary ${n}`,
  body,
  categoryIds: ['1', '2'],
  imageId: null,
  sourceName: 'City of Madison',
  sourceUrl: `https://example.org/${n}`,
  externalId: `city:${n}`,
  contentHash: String(n).padStart(64, '0'),
  audience: ['everyone'],
})

const event = (n: number): SuggestedEvent => ({
  ...suggestion(n),
  day: '2027-03-04T00:00:00.000Z',
  timeStart: '6:00 PM',
  timeEnd: null,
  venue: 'Pinney Library',
  address: null,
})

const markdown = {
  readable: 'A plain paragraph.',
  unreadable: 'Text <Unclosed name="x"> more text',
  rich: 'Intro.\n\n<Chart kind="bar" />\n\n<FactTabs tabs={[]} />\n\nOutro.',
}

describeSuggestionsContract('the in-memory fake, for posts', {
  create: async () => inMemoryPostSuggestions(),
  suggestion,
  refusable: (n) => ({ ...suggestion(n), title: '' }),
  retitle: (title) => ({ title }),
  markdown,
})

describeSuggestionsContract('the in-memory fake, for events', {
  create: async () => inMemoryEventSuggestions(),
  suggestion: event,
  refusable: (n) => ({ ...event(n), title: '' }),
  retitle: (title) => ({ title }),
  markdown,
})

describe('the in-memory fake', () => {
  it('refuses a tag the editor does not allow, with its reason', async () => {
    const { intake } = inMemoryPostSuggestions()

    expect(await intake.readBody('<Refused />')).toEqual({
      ok: false,
      problems: {
        refused: [{ tag: 'Refused', reason: 'This tag is not allowed.' }],
        unread: [],
      },
    })
  })

  it('keeps an event’s day and times in its draft', async () => {
    const { intake, desk } = inMemoryEventSuggestions()
    const answer = await intake.store(event(1), {
      publish: false,
      decision: 'Held.',
      agentRunId: 'run-1',
      sourceRunId: null,
    })
    if (answer.status !== 'stored') throw new Error('not stored')

    expect((await desk.read(answer.id))?.draft).toMatchObject({
      day: '2027-03-04T00:00:00.000Z',
      timeStart: '6:00 PM',
      timeEnd: null,
      registrationUrl: null,
      locationType: 'in-person',
    })
  })

  it('gives the pictures of the live version, and none while nothing is live', async () => {
    const { intake, desk } = inMemoryPostSuggestions({
      toDraft: (s) => ({ ...postDraftOf(s), coverId: '7', previewImageId: '8' }),
    })
    const filing = { publish: false, decision: 'Held.', agentRunId: 'run-1', sourceRunId: null }
    const answer = await intake.store(suggestion(1), filing)
    if (answer.status !== 'stored') throw new Error('not stored')
    const held = await desk.read(answer.id)

    await desk.publish(answer.id, { decision: 'Published.', approve: true })

    expect(held?.livePictures).toEqual({ coverId: null, previewImageId: null })
    expect((await desk.read(answer.id))?.livePictures).toEqual({
      coverId: '7',
      previewImageId: '8',
    })
  })

  it('can have a history it cannot read: no latest version and no version before it', async () => {
    const { intake, desk } = inMemoryPostSuggestions({ historyUnreadable: true })
    const answer = await intake.store(suggestion(1), {
      publish: false,
      decision: 'Held.',
      agentRunId: 'run-1',
      sourceRunId: null,
    })
    if (answer.status !== 'stored') throw new Error('not stored')
    await desk.saveDraft(
      answer.id,
      { title: 'Edited' },
      { decision: 'Edited.', versionOnly: false },
    )

    expect((await desk.read(answer.id))?.state).toMatchObject({
      latestVersion: null,
      previousVersionKnown: false,
      previousDecision: null,
    })
  })

  it('keeps a blank source name or link as none, as the real store does', async () => {
    const { intake, desk } = inMemoryPostSuggestions()
    const answer = await intake.store(
      { ...suggestion(1), sourceName: ' ', sourceUrl: '' },
      { publish: false, decision: 'Held.', agentRunId: 'run-1', sourceRunId: null },
    )
    if (answer.status !== 'stored') throw new Error('not stored')

    expect((await desk.read(answer.id))?.provenance).toMatchObject({
      sourceName: null,
      sourceUrl: null,
    })
  })

  it('can answer that a save did not refresh the site’s pages', async () => {
    const { intake, desk } = inMemoryPostSuggestions({ refreshFails: true })
    const answer = await intake.store(suggestion(1), {
      publish: false,
      decision: 'Held.',
      agentRunId: 'run-1',
      sourceRunId: null,
    })
    if (answer.status !== 'stored') throw new Error('not stored')

    expect(await desk.publish(answer.id, { decision: 'Published.', approve: true })).toEqual({
      status: 'saved',
      slug: 'suggestion-1',
      refreshed: false,
    })
  })
})
