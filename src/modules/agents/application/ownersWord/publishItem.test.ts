import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ItemId, ReviewedItem } from '@/platform/lib'

import type { Caller } from '../../domain/caller'
import type { PublishRequest } from '../../domain/ownersWordPorts'
import { misplacedLine } from '../../domain/pictures'
import { ON_REQUEST_PREFIX } from '../../domain/publishOnRequest'
import { textOf } from '../../testing/ownersDesk'
import { OWNER, ownersWordWorld, type OwnersWordWorld } from '../../testing/ownersWordWorld'
import { FILED_POST, SCOUT } from '../../testing/reviewHarness'
import { publishItem } from './publishItem'

/*
 * Publishing on the owner's word (#1659, #1934), on the fakes: the owner's connection before any
 * read, then the item (a held suggestion or a pending revision, by its exact title), a picture line
 * left in its text, the named source run, and only then the one publish, with the decision line.
 * Every refusal changes nothing. Through the real MCP handler and Payload's stores:
 * `cms/tools/publishItem*.payload.test.ts`.
 */

const AT = new Date('2026-12-14T09:00:00.000Z')

let w: OwnersWordWorld
let held: ItemId

const publish = (extra: Partial<PublishRequest> = {}, caller: Caller | null = OWNER) =>
  publishItem(
    w.publishStores(),
    caller,
    { collection: 'posts', id: held, title: FILED_POST.title, ...extra },
    AT,
  )

beforeEach(async () => {
  w = ownersWordWorld()
  held = await w.file()
})

describe('the owner’s connection comes first', () => {
  it.each([
    ['no caller', null],
    ['an API key, whatever its scopes', { ...OWNER, credential: 'key' as const }],
    ['a caller the server recorded no credential for', { ...OWNER, credential: null }],
    ['an OAuth caller without publish', SCOUT],
  ])('refuses %s before the desk reads anything', async (_, caller) => {
    const read = vi.spyOn(w.posts.desk, 'read')
    const ownerOf = vi.spyOn(w.runLog, 'ownerOf')
    expect(await publish({ sourceRunId: 'scout-1' }, caller)).toEqual({ refused: 'not-allowed' })
    expect(read).not.toHaveBeenCalled()
    expect(ownerOf).not.toHaveBeenCalled()
    expect(await w.liveTitle(held)).toBeNull()
  })
})

describe('a held suggestion', () => {
  it('goes live approved, with the decision naming the caller, and answers its slug', async () => {
    expect(await publish()).toEqual({
      status: 'published',
      collection: 'posts',
      id: held,
      slug: FILED_POST.slug,
      by: OWNER.id,
    })
    const item = await w.read(held)
    expect(item.state).toMatchObject({ liveStatus: 'published', moderationStatus: 'approved' })
    expect(item.state.publishDecision).toMatch(
      `\n${ON_REQUEST_PREFIX} (agent account ${OWNER.id}, ${AT.toISOString()}).`,
    )
  })

  it('reaches the desk of the collection named', async () => {
    const event = await w.fileEvent()
    const answer = await publish({ collection: 'events', id: event, title: w.eventTitle })
    expect(answer).toMatchObject({ status: 'published', collection: 'events', id: event })
    expect(await w.liveTitle(held)).toBeNull()
  })

  it('records the run it was reviewed from when the caller may name it', async () => {
    await publish({ sourceRunId: 'owner-1' })
    expect(await w.sourceRunOf(held)).toBe('owner-1')
  })

  it.each([
    ['another agent’s run', 'scout-1'],
    ['a run that does not exist', 'nowhere-1'],
  ])('refuses %s with the one answer, and publishes nothing', async (_, run) => {
    expect(await publish({ sourceRunId: run })).toEqual({ refused: 'not-publishable' })
    expect(await w.liveTitle(held)).toBeNull()
  })
})

describe('a pending revision', () => {
  it('goes live without approving it or recording a source run', async () => {
    const live = await w.liveWithRevision('Holiday pickup (revised)')
    const answer = await publish({
      id: live,
      title: 'Holiday pickup (revised)',
      sourceRunId: 'owner-1',
    })
    expect(answer).toMatchObject({ status: 'published', id: live })
    const item = await w.read(live)
    expect(item.state.moderationStatus).toBe('approved')
    expect(item.state.publishDecision).toMatch(/\nRevision published on request /)
    expect(await w.sourceRunOf(live)).toBeNull()
    expect(await w.liveTitle(live)).toBe('Holiday pickup (revised)')
  })
})

describe('one refusal for anything else, and nothing changes', () => {
  it.each([
    ['an id the store never gave', () => ({ id: '999' })],
    ['another title', () => ({ title: 'Something else' })],
    ['an item already live', async () => ({ id: await w.fileLive() })],
  ])('refuses %s', async (_, extra) => {
    const named = await extra()
    expect(await publish({ title: FILED_POST.title, ...named })).toEqual({
      refused: 'not-publishable',
    })
    expect(await w.liveTitle(held)).toBeNull()
  })

  it('refuses a text with a picture line still in it, before the source run is read', async () => {
    const pictured = await w.file({ body: textOf('Come early.', '[picture: door-creek]') })
    const ownerOf = vi.spyOn(w.runLog, 'ownerOf')
    const answer = await publish({ id: pictured, sourceRunId: 'owner-1' })
    expect(answer).toMatchObject({ refused: 'picture-line' })
    expect(ownerOf).not.toHaveBeenCalled()
    expect(await w.liveTitle(pictured)).toBeNull()
  })

  it('words a picture line out of place for what it is, a held suggestion here', async () => {
    const pictured = await w.file({ body: textOf('See [picture: door-creek] here.') })
    const answer = await publish({ id: pictured })
    expect(answer).toEqual({
      refused: 'picture-line',
      problem: misplacedLine('door-creek', 'published', false),
    })
  })

  it('answers a save the store refuses as its own refusal', async () => {
    const stores = w.publishStores()
    stores.desks.posts = {
      ...stores.desks.posts,
      publish: async () => ({ status: 'refused' }),
    }
    const answer = await publishItem(
      stores,
      OWNER,
      { collection: 'posts', id: held, title: FILED_POST.title },
      AT,
    )
    expect(answer).toEqual({ refused: 'not-saved' })
  })
})

describe('the slug it answers', () => {
  it('falls back to the one read when the save names none', async () => {
    const stores = w.publishStores()
    const real = stores.desks.posts
    stores.desks.posts = {
      read: (id) => real.read(id),
      publish: async (id, how) => ({ ...(await real.publish(id, how)), slug: null }) as never,
    }
    const answer = await publishItem(
      stores,
      OWNER,
      { collection: 'posts', id: held, title: FILED_POST.title },
      AT,
    )
    expect(answer).toMatchObject({ slug: FILED_POST.slug })
  })

  it('is none when neither the save nor the read knows one', async () => {
    const stores = w.publishStores()
    const real = stores.desks.posts
    stores.desks.posts = {
      read: async (id) => {
        const item = await real.read(id)
        return item && ({ ...item, slug: null } as ReviewedItem<never>)
      },
      publish: async (id, how) => ({ ...(await real.publish(id, how)), slug: null }) as never,
    }
    const answer = await publishItem(
      stores,
      OWNER,
      { collection: 'posts', id: held, title: FILED_POST.title },
      AT,
    )
    expect(answer).toMatchObject({ status: 'published', slug: null })
  })
})
