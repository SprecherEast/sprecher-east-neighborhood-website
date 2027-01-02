import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { RichTextValue } from '@/platform/lib'
import { block, p, root } from '@/platform/lib/lexicalNodes'

import type { Caller } from '../../domain/caller'
import type { RevisionChanges } from '../../domain/ownersWordPorts'
import { deskOf, liveItem, type StubDesk, TITLE } from '../../testing/ownersDesk'
import { draftRevision } from './draftRevision'

/*
 * The rates of a live post's tax bill on the owner's word (#2285), on a stubbed desk: saved with the
 * words corrected in the same call, and a bill that can't take them refuses the whole call. What the
 * walk changes and refuses: `domain/billRates.test.ts`.
 */

const OWNER: Caller = { id: '2', scopes: ['read', 'suggest', 'publish'], credential: 'oauth' }

const post = (note: string, row: Record<string, unknown>) =>
  root([
    p(note),
    block('b1', { blockType: 'billShare', years: [{ id: 'y1', year: 2027, city: 6.9, ...row }] }),
  ]) as unknown as RichTextValue

let posts: StubDesk

beforeEach(() => {
  posts = deskOf(liveItem({ body: post('The county rate comes in December.', {}) }))
})

const revise = (changes: RevisionChanges) =>
  draftRevision(
    { desks: { posts, events: deskOf(null) }, bodies: { posts: vi.fn(), events: vi.fn() } },
    OWNER,
    { collection: 'posts', id: '7', title: TITLE, changes },
    new Date('2027-01-02T09:00:00.000Z'),
    () => 'new-id',
  )

describe('a tax bill’s rates', () => {
  it('are saved with the words corrected in the same call', async () => {
    const answer = await revise({
      replaceText: [{ from: 'comes in December', to: 'is set' }],
      billRates: {
        year: 2027,
        county: 2.3,
        sources: [{ label: 'County', url: 'https://example.org/county' }],
      },
    })
    expect(answer).toMatchObject({
      status: 'revision-drafted',
      changed: ['replaceText', 'billRates'],
    })
    expect(posts.saveDraft.mock.calls[0]?.[1]).toEqual({
      body: post('The county rate is set.', {
        county: 2.3,
        sources: [{ id: 'new-id', linkLabel: 'County', linkUrl: 'https://example.org/county' }],
      }),
    })
  })

  it('refuse the whole call when the bill has no such year, and nothing is saved', async () => {
    const answer = await revise({
      replaceText: [{ from: 'comes in December', to: 'is set' }],
      billRates: { year: 2031, county: 2.3 },
    })
    expect(answer).toEqual({
      refused: 'changes',
      problem: expect.stringContaining('no row for 2031'),
    })
    expect(posts.saveDraft).not.toHaveBeenCalled()
  })
})
