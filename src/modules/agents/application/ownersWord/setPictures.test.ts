import { beforeEach, describe, expect, it } from 'vitest'

import type { RichTextValue } from '@/platform/lib'
import { inMemoryCategoryStore } from '@/platform/lib/testing/inMemoryCategoryStore'

import type { Caller } from '../../domain/caller'
import type { PicturesRequest } from '../../domain/ownersWordPorts'
import { misplacedLine } from '../../domain/pictures'
import { inMemoryPictureLibrary } from '../../testing/inMemoryPictureLibrary'
import {
  deskOf,
  heldItem,
  liveItem,
  revisedItem,
  type StubDesk,
  textOf,
  TITLE,
} from '../../testing/ownersDesk'
import { setPictures } from './setPictures'

/*
 * Pictures on the owner's word (#1671, #1935), on stubbed desks that record every call, a fake
 * library and the kernel's in-memory categories: the owner's connection before any read, a held
 * suggestion or a pending revision by its exact title, a picture line where no picture can go, the
 * list against the library and the text's lines, then each picture's media item and one save (a
 * draft version only on a revision). Every refusal is a value, saves nothing and makes no media.
 * The whole call through the real MCP handler, the library's files and the Payload store:
 * `cms/tools/setPictures.payload.test.ts` and `draftRevision.pictures.payload.test.ts`.
 */

const OWNER: Caller = { id: '2', scopes: ['read', 'suggest', 'publish'], credential: 'oauth' }
const AT = new Date('2026-12-14T09:00:00.000Z')
const REVISED = `${TITLE} (revised)`

/** `news` (no picture) under `city` (picture 20). */
const categories = inMemoryCategoryStore([
  { id: '3', slug: 'news', title: 'News', parentId: '4' },
  { id: '4', slug: 'city', title: 'City', defaultPicture: '20' },
])

/** A text whose picture line sits in a quote, where no picture can go. */
const QUOTED = {
  root: {
    type: 'root',
    children: [{ type: 'quote', children: [{ type: 'text', text: '[picture: rink]' }] }],
  },
} as unknown as RichTextValue

let desk: StubDesk
let fake: ReturnType<typeof inMemoryPictureLibrary>

beforeEach(() => {
  desk = deskOf(heldItem({ body: textOf('Intro.', '[picture: rink]') }))
  fake = inMemoryPictureLibrary(['door-creek', 'rink'])
})

const set = (
  pictures: string[],
  extra: Partial<PicturesRequest> = {},
  caller: Caller | null = OWNER,
) =>
  setPictures(
    { desks: { posts: desk, events: desk }, library: fake.library, categories },
    caller,
    { collection: 'events', id: '7', title: TITLE, pictures, ...extra },
    AT,
    () => 'block-1',
  )

const savedWith = () => {
  expect(desk.saveDraft).toHaveBeenCalledOnce()
  const [id, changes, how] = desk.saveDraft.mock.calls[0] ?? []
  return { id, changes: changes as Record<string, unknown>, how }
}

/** Nothing saved and no media made. */
const unchanged = () => {
  expect(desk.saveDraft).not.toHaveBeenCalled()
  expect(fake.made).toEqual([])
}

describe('who and what may get pictures', () => {
  it.each([
    ['no caller', null],
    ['an API key, whatever its scopes', { ...OWNER, credential: 'key' as const }],
    ['a caller the server recorded no credential for', { ...OWNER, credential: null }],
    ['an OAuth caller without publish', { ...OWNER, scopes: ['read', 'suggest'] as const }],
  ])('refuses %s before the desk reads anything', async (_, caller) => {
    expect(await set(['door-creek', 'rink'], {}, caller)).toEqual({ refused: 'not-allowed' })
    expect(desk.read).not.toHaveBeenCalled()
    unchanged()
  })

  it.each([
    ['an id the store never gave', () => deskOf(null)],
    ['a live item with nothing pending', () => deskOf(liveItem())],
  ])('refuses %s with one answer', async (_, make) => {
    desk = make()
    expect(await set([])).toEqual({ refused: 'not-a-held-draft' })
    unchanged()
  })

  it('refuses another title', async () => {
    expect(await set(['door-creek', 'rink'], { title: 'Another title' })).toEqual({
      refused: 'not-a-held-draft',
    })
    unchanged()
  })

  it.each([
    [['made-up'], /no picture named "made-up" in the approved library/],
    [['door-creek', 'door-creek'], /"door-creek" is listed twice/],
    [['door-creek'], /has a \[picture: rink\] line, but "rink" is not in the list/],
    [['door-creek', 'rink', 'made-up'], /no picture named "made-up"/],
  ])('refuses the list %j, in the words of the picture rules', async (pictures, words) => {
    expect(await set(pictures)).toEqual({
      refused: 'pictures',
      problem: expect.stringMatching(words),
    })
    unchanged()
  })

  it('refuses a picture the text has no line for', async () => {
    desk = deskOf(heldItem({ body: textOf('Intro.') }))
    expect(await set(['door-creek', 'rink'])).toEqual({
      refused: 'pictures',
      problem: expect.stringMatching(/no \[picture: rink\] line/),
    })
    unchanged()
  })

  it.each([
    ['a held suggestion, sending it to staff', () => heldItem({ body: QUOTED }), TITLE, false],
    [
      'a revision, sending it to draftRevision',
      () => revisedItem(REVISED, { body: QUOTED }),
      REVISED,
      true,
    ],
  ])('refuses a line no picture can go in, on %s (#1848)', async (_, make, title, revision) => {
    desk = deskOf(make())
    expect(await set(['door-creek', 'rink'], { title })).toEqual({
      refused: 'picture-line',
      problem: misplacedLine('rink', 'changed', revision),
    })
    unchanged()
  })

  it('answers a save the store refuses as its own refusal', async () => {
    desk.saveDraft.mockResolvedValueOnce({ status: 'refused' })
    expect(await set(['door-creek', 'rink'])).toEqual({ refused: 'not-saved' })
  })
})

describe('a held suggestion', () => {
  it('gets the cover as both pictures and the others in its text, saved whole', async () => {
    const answer = await set(['door-creek', 'rink'])
    const { id, changes, how } = savedWith()
    expect(id).toBe('7')
    expect(changes).toMatchObject({ coverId: '31', previewImageId: '31' })
    expect(JSON.stringify(changes.body)).toContain('"blockName":"picture: rink"')
    expect(JSON.stringify(changes.body)).toContain('"media":32')
    expect(how).toEqual({
      decision: `Pictures set on request through the AI agent address (agent account 2, ${AT.toISOString()}): cover door-creek; in the text: rink.`,
      versionOnly: false,
    })
    expect(answer).toEqual({
      status: 'pictures-set',
      collection: 'events',
      id: '7',
      cover: 'door-creek',
      inText: ['rink'],
      by: '2',
    })
  })

  it('makes each library picture one media item, found again on the next call', async () => {
    await set(['door-creek', 'rink'])
    desk = deskOf(heldItem({ body: textOf('Intro.', '[picture: rink]') }))
    await set(['door-creek', 'rink'])
    expect(fake.made).toEqual(['door-creek', 'rink'])
    expect(savedWith().changes).toMatchObject({ coverId: '31' })
  })

  it('gets a picture once when its line is repeated, the later line taken out (#1848)', async () => {
    desk = deskOf(heldItem({ body: textOf('[picture: rink]', 'Middle.', '[picture: rink]') }))
    const answer = await set(['door-creek', 'rink'])
    const body = JSON.stringify(savedWith().changes.body)
    expect(body.match(/"blockName":"picture: rink"/g)).toHaveLength(1)
    expect(body).not.toContain('[picture: rink]')
    expect(answer).toMatchObject({ inText: ['rink'] })
  })

  it('gets its category’s picture, or its parent’s, back when the pictures are taken out', async () => {
    desk = deskOf(heldItem({ categoryIds: ['3', '4'] }))
    expect(await set([])).toMatchObject({ cover: null, inText: [] })
    expect(savedWith().changes).toMatchObject({ coverId: '20', previewImageId: '20' })
    expect(savedWith().how).toMatchObject({
      decision: `Pictures taken out on request through the AI agent address (agent account 2, ${AT.toISOString()}).`,
    })
  })

  it('gets no picture back when it has no category', async () => {
    desk = deskOf(heldItem({ categoryIds: [] }))
    await set([])
    expect(savedWith().changes).toMatchObject({ coverId: null, previewImageId: null })
  })
})

describe('a pending revision', () => {
  it('saves a draft version only, so the live version stays up', async () => {
    desk = deskOf(revisedItem())
    await set(['door-creek'], { title: REVISED })
    expect(savedWith().how).toMatchObject({ versionOnly: true })
  })

  it('gets the live cover and link-preview picture back when the pictures are taken out', async () => {
    desk = deskOf(revisedItem(REVISED, { categoryIds: ['3'] }))
    await set([], { title: REVISED })
    expect(savedWith().changes).toMatchObject({ coverId: '11', previewImageId: '12' })
  })
})
