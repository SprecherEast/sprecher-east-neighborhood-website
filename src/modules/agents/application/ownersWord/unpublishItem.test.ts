import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ItemId } from '@/platform/lib'

import type { Caller } from '../../domain/caller'
import type { NamedItem } from '../../domain/ownersWordPorts'
import { FILED_POST, SCOUT } from '../../testing/reviewHarness'
import { OWNER, ownersWordWorld, type OwnersWordWorld } from '../../testing/ownersWordWorld'
import { publishItem } from './publishItem'
import { unpublishItem } from './unpublishItem'

/*
 * Taking back on the owner's word (#1659, #1934), on the fakes: the owner's connection before any
 * read, then only what `publishItem` published and nobody saved since, back to the review queue
 * with the decision line. Every refusal changes nothing. Through the real MCP handler and Payload's
 * stores: `cms/tools/publishItem*.payload.test.ts`.
 */

const AT = new Date('2026-12-14T10:00:00.000Z')

let w: OwnersWordWorld
let item: ItemId

const named = (extra: Partial<NamedItem> = {}): NamedItem => ({
  collection: 'posts',
  id: item,
  title: FILED_POST.title,
  ...extra,
})

const takeBack = (extra: Partial<NamedItem> = {}, caller: Caller | null = OWNER) =>
  unpublishItem(w.takeBackStores(), caller, named(extra), AT)

/** Files a suggestion and publishes it on the owner's word, in `world`; its id. */
async function publishedOnRequest(world: OwnersWordWorld) {
  const id = await world.file()
  const answer = await publishItem(
    world.publishStores(),
    OWNER,
    { collection: 'posts', id, title: FILED_POST.title },
    new Date('2026-12-14T09:00:00.000Z'),
  )
  if (!('status' in answer)) throw new Error('The publish was refused')
  return id
}

beforeEach(async () => {
  w = ownersWordWorld()
  item = await publishedOnRequest(w)
})

describe('the owner’s connection comes first', () => {
  it.each([
    ['no caller', null],
    ['an API key, whatever its scopes', { ...OWNER, credential: 'key' as const }],
    ['a caller the server recorded no credential for', { ...OWNER, credential: null }],
    ['an OAuth caller without publish', SCOUT],
  ])('refuses %s before the desk reads anything', async (_, caller) => {
    const read = vi.spyOn(w.posts.desk, 'read')
    expect(await takeBack({}, caller)).toEqual({ refused: 'not-allowed' })
    expect(read).not.toHaveBeenCalled()
    expect(await w.liveTitle(item)).toBe(FILED_POST.title)
  })
})

describe('what publishItem published, unsaved since', () => {
  it('goes back to the review queue with the decision naming the caller', async () => {
    expect(await takeBack()).toEqual({
      status: 'unpublished',
      collection: 'posts',
      id: item,
      refreshed: true,
      by: OWNER.id,
    })
    const read = await w.read(item)
    expect(read.state).toMatchObject({ liveStatus: 'draft', moderationStatus: 'suggested' })
    expect(read.state.publishDecision).toMatch(
      `\nTaken back to the review queue on request through the AI agent address (agent account ${OWNER.id}, ${AT.toISOString()}).`,
    )
  })

  it('answers that the steps after saving did not run', async () => {
    w = ownersWordWorld({ refreshFails: true })
    item = await publishedOnRequest(w)
    expect(await takeBack()).toMatchObject({ status: 'unpublished', refreshed: false })
  })
})

describe('one refusal for anything else, and nothing changes', () => {
  it.each([
    ['an id the store never gave', () => ({ id: '999' })],
    ['another title', () => ({ title: 'Something else' })],
    ['a held suggestion, which nothing published', async () => ({ id: await w.file() })],
    ['an item live some other way', async () => ({ id: await w.fileLive() })],
  ])('refuses %s', async (_, extra) => {
    expect(await takeBack(await extra())).toEqual({ refused: 'not-taken-back' })
    expect(await w.liveTitle(item)).toBe(FILED_POST.title)
  })

  it('refuses an item saved since it was published', async () => {
    await w.posts.desk.saveDraft(
      item,
      { summary: 'Staff changed it.' },
      { decision: 'Staff edit.', versionOnly: true },
    )
    expect(await takeBack()).toEqual({ refused: 'not-taken-back' })
  })

  it('refuses when the item’s history can’t be read', async () => {
    w = ownersWordWorld({ historyUnreadable: true })
    item = await publishedOnRequest(w)
    expect(await takeBack()).toEqual({ refused: 'not-taken-back' })
    expect(await w.liveTitle(item)).toBe(FILED_POST.title)
  })

  it('answers a save the store refuses as its own refusal', async () => {
    const stores = w.takeBackStores()
    stores.desks.posts = { ...stores.desks.posts, takeBack: async () => ({ status: 'refused' }) }
    expect(await unpublishItem(stores, OWNER, named(), AT)).toEqual({ refused: 'not-saved' })
  })
})
