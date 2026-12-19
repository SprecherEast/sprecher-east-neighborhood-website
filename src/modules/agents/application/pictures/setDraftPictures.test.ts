import { beforeEach, describe, expect, it } from 'vitest'

import type { ItemId, RichTextValue } from '@/platform/lib'
import { p, root, text } from '@/platform/lib/lexicalNodes'

import type { Caller } from '../../domain/caller'
import { misplacedDraftLine, NO_PICTURES } from '../../domain/draftPictures'
import { markersIn, placedMediaIn, placedOf } from '../../domain/pictures'
import { takenBackDecision } from '../../domain/publishOnRequest'
import type { DraftPicturesRequest } from '../../domain/draftPicturePorts'
import type { PictureLibrary } from '../../domain/ports'
import { textOf } from '../../testing/ownersDesk'
import {
  FILED_POST,
  type ReviewHarness,
  reviewHarness,
  REVIEWER,
  SCOUT,
} from '../../testing/reviewHarness'
import { setDraftPictures } from './setDraftPictures'

/*
 * Pictures on a draft the caller's own run filed (#2044), on the fakes: every refusal changes
 * nothing, and a placement records one line. Through the real MCP handler and Payload's stores:
 * `cms/tools/setDraftPictures.payload.test.ts`.
 */

const AT = new Date('2026-12-14T09:00:00.000Z')
const SCOUT_SUGGESTS: Caller = { ...SCOUT, scopes: ['read', 'suggest'] }

let h: ReviewHarness
let post: ItemId
let made: string[]

/** A library of three pictures, each made a media item on first use. */
const library: PictureLibrary = {
  names: async () => new Set(['pinney-book-sale', 'door-creek', 'library-hours']),
  mediaOf: async (name) => {
    made.push(name)
    return { id: `m-${name}`, inBody: `body-${name}` }
  },
}

const place = (extra: Partial<DraftPicturesRequest> = {}, caller: Caller | null = SCOUT_SUGGESTS) =>
  setDraftPictures(
    { desks: { posts: h.posts.desk, events: h.events.desk }, runLog: h.runLog, library },
    caller,
    {
      collection: 'posts',
      id: post,
      title: FILED_POST.title,
      pictures: ['pinney-book-sale'],
      ...extra,
    },
    AT,
    () => 'block-1',
  )

async function read() {
  const item = await h.posts.desk.read(post)
  if (!item) throw new Error('The draft is gone')
  return item
}

beforeEach(async () => {
  h = reviewHarness()
  made = []
  post = await h.file({ ...FILED_POST, body: textOf('Come early.', '[picture: door-creek]') })
})

describe('a placement that is refused, and changes nothing', () => {
  let before: string | null

  beforeEach(async () => {
    before = (await read()).state.latestVersion
  })

  const unchanged = async () => {
    expect((await read()).state.latestVersion).toBe(before)
    expect(made).toEqual([])
  }

  it('from no caller, one the MCP address did not check, or one without suggest', async () => {
    for (const caller of [
      null,
      { ...SCOUT_SUGGESTS, credential: null },
      { ...SCOUT_SUGGESTS, scopes: ['read', 'runs'] as Caller['scopes'] },
    ]) {
      expect(await place({}, caller)).toEqual({ refused: 'not-found' })
    }
    await unchanged()
  })

  it('on another agent’s draft, with the same answer as a missing one', async () => {
    const reviewer: Caller = { ...REVIEWER, scopes: ['read', 'suggest'] }
    expect(await place({}, reviewer)).toEqual({ refused: 'not-found' })
    expect(await place({ id: '99' })).toEqual({ refused: 'not-found' })
    await unchanged()
  })

  it('on a draft whose run has no owner or is gone', async () => {
    const ownerless = await h.file(
      { ...FILED_POST, externalId: 'x:1', contentHash: 'f'.repeat(64) },
      'ownerless-1',
    )
    const gone = await h.file(
      { ...FILED_POST, externalId: 'x:2', contentHash: 'e'.repeat(64) },
      'no-such-run',
    )
    expect(await place({ id: ownerless })).toEqual({ refused: 'not-found' })
    expect(await place({ id: gone })).toEqual({ refused: 'not-found' })
    await unchanged()
  })

  it('under another title', async () => {
    expect(await place({ title: 'Something else' })).toEqual({ refused: 'not-found' })
    await unchanged()
  })

  it('on a live item, and on one taken back to the queue', async () => {
    await h.posts.desk.publish(post, { decision: 'Published by staff.', approve: false })
    before = (await read()).state.latestVersion
    expect(await place()).toEqual({ refused: 'not-found' })
    await h.posts.desk.takeBack(post, { decision: takenBackDecision(3, AT) })
    before = (await read()).state.latestVersion
    expect((await read()).state.moderationStatus).toBe('suggested')
    expect(await place()).toEqual({ refused: 'not-found' })
    await unchanged()
  })

  it('with a name that is not in the library, or no picture at all', async () => {
    expect(await place({ pictures: ['made-up'] })).toEqual({
      refused: 'pictures',
      problem: expect.stringMatching(/no picture named "made-up" in the approved library/),
    })
    expect(await place({ pictures: [] })).toEqual({ refused: 'pictures', problem: NO_PICTURES })
    await unchanged()
  })

  it('with a picture line in a list, where no picture can go, in words the scout can act on', async () => {
    const listed = root([
      p('Come early.'),
      {
        type: 'list',
        version: 1,
        children: [{ type: 'listitem', version: 1, children: [text('[picture: door-creek]')] }],
      },
    ]) as unknown as RichTextValue
    const id = await h.file({
      ...FILED_POST,
      externalId: 'x:3',
      contentHash: 'd'.repeat(64),
      body: listed,
    })
    expect(await place({ id, pictures: ['pinney-book-sale', 'door-creek'] })).toEqual({
      refused: 'pictures',
      problem: misplacedDraftLine('door-creek'),
    })
    expect(await place({ id })).toEqual({
      refused: 'pictures',
      problem: misplacedDraftLine('door-creek'),
    })
    expect(misplacedDraftLine('door-creek')).toMatch(/leave them to staff/)
    await unchanged()
  })

  it('with a picture the text has no line for', async () => {
    expect(await place({ pictures: ['pinney-book-sale', 'library-hours'] })).toEqual({
      refused: 'pictures',
      problem: expect.stringMatching(/no \[picture: library-hours\] line/),
    })
    await unchanged()
  })
})

describe('a placement on the caller’s own waiting draft', () => {
  it('sets the cover and link preview, fills the line, and records one decision', async () => {
    const answer = await place({ pictures: ['pinney-book-sale', 'door-creek'] })
    expect(answer).toEqual({
      status: 'pictures-set',
      collection: 'posts',
      id: post,
      cover: 'pinney-book-sale',
      inText: ['door-creek'],
    })
    const { draft, state } = await read()
    expect(draft.coverId).toBe('m-pinney-book-sale')
    expect(draft.previewImageId).toBe('m-pinney-book-sale')
    expect(markersIn(draft.body)).toEqual(['door-creek'])
    expect(placedMediaIn(draft.body)).toEqual(new Map([['door-creek', 'body-door-creek']]))
    expect(
      (draft.body as unknown as { root: { children: unknown[] } }).root.children.map(placedOf),
    ).toEqual([null, 'door-creek'])
    expect(state.publishDecision?.split('\n').at(-1)).toBe(
      'Pictures set by the AI agent that filed it (agent account 10, 2026-12-14T09:00:00.000Z): ' +
        'cover pinney-book-sale; in the text: door-creek.',
    )
    expect(state.moderationStatus).toBe('suggested')
    expect(state.liveStatus).toBe('draft')
  })

  it('can be called again, replacing what it placed', async () => {
    await place({ pictures: ['pinney-book-sale', 'door-creek'] })
    await place({ pictures: ['library-hours', 'door-creek'] })
    const { draft, state } = await read()
    expect(draft.coverId).toBe('m-library-hours')
    expect(state.publishDecision?.split('\n')).toHaveLength(3)
  })
})
