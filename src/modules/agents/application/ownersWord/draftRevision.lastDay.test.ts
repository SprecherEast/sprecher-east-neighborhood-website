import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Caller } from '../../domain/caller'
import type { RevisionChanges } from '../../domain/ownersWordPorts'
import { REVISION_PREFIX } from '../../domain/revision'
import { deskOf, liveItem, type StubDesk, TITLE } from '../../testing/ownersDesk'
import { draftRevision } from './draftRevision'

/*
 * A live post's last current day on the owner's word (#2189), on stubbed desks: the day is handed
 * to the posts desk in the contract's words, alone or with other changes, and `null` clears it. That
 * only a post has one is the tool's schema's rule: `cms/tools/draftRevision.test.ts`.
 */

const OWNER: Caller = { id: '2', scopes: ['read', 'suggest', 'publish'], credential: 'oauth' }
const AT = new Date('2026-12-29T09:00:00.000Z')

let posts: StubDesk
let events: StubDesk

beforeEach(() => {
  posts = deskOf(liveItem())
  events = deskOf(liveItem())
})

const revise = (changes: RevisionChanges) =>
  draftRevision(
    { desks: { posts, events }, bodies: { posts: vi.fn(), events: vi.fn() } },
    OWNER,
    { collection: 'posts', id: '7', title: TITLE, changes },
    AT,
    () => 'block-1',
  )

describe('a post’s last current day', () => {
  it.each([
    ['sets it', '2026-11-30'],
    ['clears it', null],
  ])('%s as a draft version, and changes nothing else', async (_, activeUntil) => {
    expect(await revise({ activeUntil })).toMatchObject({
      status: 'revision-drafted',
      title: TITLE,
      changed: ['activeUntil'],
    })
    expect(posts.saveDraft).toHaveBeenCalledExactlyOnceWith(
      '7',
      { currentUntil: activeUntil },
      {
        decision: `${REVISION_PREFIX} (agent account 2, ${AT.toISOString()}): activeUntil.`,
        versionOnly: true,
        version: 'v2',
      },
    )
    expect(events.saveDraft).not.toHaveBeenCalled()
  })

  it('goes with the other changes of the same call', async () => {
    await revise({ summary: 'It is over.', activeUntil: '2026-11-30' })
    expect(posts.saveDraft.mock.calls[0]?.[1]).toMatchObject({
      summary: 'It is over.',
      currentUntil: '2026-11-30',
    })
  })

  it('is left alone when the call does not name it', async () => {
    await revise({ summary: 'New card text.' })
    expect(posts.saveDraft.mock.calls[0]?.[1]).not.toHaveProperty('currentUntil')
  })
})
