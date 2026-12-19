import { beforeEach, describe, expect, it } from 'vitest'

import type { RichTextValue } from '@/platform/lib'

import type { Caller } from '../../domain/caller'
import type { NamedItem, PublishRequest } from '../../domain/ownersWordPorts'
import { misplacedLine, PICTURE_LINES_LEFT } from '../../domain/pictures'
import type { RunLog } from '../../domain/ports'
import { ON_REQUEST_PREFIX } from '../../domain/publishOnRequest'
import {
  deskOf,
  heldItem,
  publishedOnRequest,
  revisedItem,
  type StubDesk,
  textOf,
  TITLE,
} from '../../testing/ownersDesk'
import { publishItem } from './publishItem'
import { unpublishItem } from './unpublishItem'

/*
 * What `publishItem` and `unpublishItem` ask of the review desk (#1873, #1934), on stubbed desks
 * that record every call: the owner's connection first, the review rules on what the desk read,
 * then the one call the rules allow, with exactly the decision, approval and source run as before
 * the flows moved. The same flows on the kernel's in-memory store: `publishItem.test.ts` and
 * `unpublishItem.test.ts` beside this file.
 */

const OWNER: Caller = { id: '2', scopes: ['read', 'suggest', 'publish'], credential: 'oauth' }
const AT = new Date('2026-12-14T09:00:00.000Z')
const ITEM: NamedItem = { collection: 'posts', id: '7', title: TITLE }

/** Who owns each run the run log knows: `scout-1` is the owner's own. */
const owners = new Map<string, string>([
  ['scout-1', '2'],
  ['theirs', '10'],
])
const runLog: Pick<RunLog, 'ownerOf'> = { ownerOf: async (run) => owners.get(run) }

/** A text whose picture line sits in a list, where no picture can go. */
const LISTED = {
  root: {
    type: 'root',
    children: [
      {
        type: 'list',
        children: [
          { type: 'listitem', children: [{ type: 'text', text: '[picture: door-creek]' }] },
        ],
      },
    ],
  },
} as unknown as RichTextValue

let desk: StubDesk

beforeEach(() => {
  desk = deskOf(heldItem())
})

const desks = () => ({ posts: desk, events: desk })
const publish = (extra: Partial<PublishRequest> = {}, caller: Caller | null = OWNER) =>
  publishItem({ desks: desks(), runLog }, caller, { ...ITEM, ...extra }, AT)
const unpublish = (caller: Caller | null = OWNER) =>
  unpublishItem({ desks: desks() }, caller, ITEM, AT)

describe('the owner’s connection comes first', () => {
  it.each([
    ['an API key', { ...OWNER, credential: 'key' as const }],
    ['no publish scope', { ...OWNER, scopes: ['read', 'suggest'] as const }],
  ])('refuses %s before the desk reads anything', async (_, caller) => {
    expect(await publish({}, caller)).toEqual({ refused: 'not-allowed' })
    expect(await unpublish(caller)).toEqual({ refused: 'not-allowed' })
    expect(desk.read).not.toHaveBeenCalled()
    expect(desk.publish).not.toHaveBeenCalled()
    expect(desk.takeBack).not.toHaveBeenCalled()
  })
})

describe('publishItem', () => {
  it('publishes a held suggestion, approved, by its id, and answers its slug', async () => {
    const answer = await publish()
    expect(desk.read).toHaveBeenCalledWith('7')
    expect(desk.publish).toHaveBeenCalledWith('7', {
      decision: `${ON_REQUEST_PREFIX} (agent account 2, ${AT.toISOString()}).`,
      approve: true,
    })
    expect(answer).toEqual({
      status: 'published',
      collection: 'posts',
      id: '7',
      slug: 'door-creek-skating',
      by: '2',
    })
  })

  it('records the run it was reviewed from only when the run may be named', async () => {
    await publish({ sourceRunId: 'scout-1' })
    expect(desk.publish.mock.calls[0]?.[1]).toMatchObject({ sourceRunId: 'scout-1' })
  })

  it('refuses a run the caller may not name with its one answer, and publishes nothing', async () => {
    expect(await publish({ sourceRunId: 'theirs' })).toEqual({ refused: 'not-publishable' })
    expect(desk.publish).not.toHaveBeenCalled()
  })

  it('makes a pending revision live without approving it or naming a run', async () => {
    desk = deskOf(revisedItem())
    await publish({ title: `${TITLE} (revised)`, sourceRunId: 'scout-1' })
    expect(desk.publish.mock.calls[0]?.[1]).toEqual({
      decision: expect.stringMatching(/^Revision published on request /),
      approve: false,
    })
  })

  it.each([
    ['an id the store never gave', () => null],
    ['another title', () => ({ ...heldItem(), state: { ...heldItem().state, title: 'Other' } })],
    ['an item already live', () => publishedOnRequest()],
  ])('refuses %s with one answer, and publishes nothing', async (_, found) => {
    desk = deskOf(found())
    expect(await publish()).toEqual({ refused: 'not-publishable' })
    expect(desk.publish).not.toHaveBeenCalled()
  })

  it('refuses a text that still has a picture line', async () => {
    desk = deskOf(heldItem({ body: textOf('Intro.', '[picture: door-creek]') }))
    expect(await publish()).toEqual({ refused: 'picture-line', problem: PICTURE_LINES_LEFT })
    expect(desk.publish).not.toHaveBeenCalled()
  })

  it.each([
    ['a held suggestion, sending it to staff', () => heldItem({ body: LISTED }), TITLE, false],
    [
      'a revision, sending it to draftRevision',
      () => revisedItem(`${TITLE} (revised)`, { body: LISTED }),
      `${TITLE} (revised)`,
      true,
    ],
  ])('refuses a picture line inside a list on %s (#1848)', async (_, found, title, revision) => {
    desk = deskOf(found())
    expect(await publish({ title })).toEqual({
      refused: 'picture-line',
      problem: misplacedLine('door-creek', 'published', revision),
    })
    expect(desk.publish).not.toHaveBeenCalled()
  })

  it('answers a save the store refuses as its own refusal', async () => {
    desk.publish.mockResolvedValueOnce({ status: 'refused' })
    expect(await publish()).toEqual({ refused: 'not-saved' })
  })

  it('answers no slug when none is known', async () => {
    desk = deskOf({ ...heldItem(), slug: null })
    desk.publish.mockResolvedValueOnce({ status: 'saved', slug: null, refreshed: true })
    expect(await publish()).toMatchObject({ status: 'published', slug: null })
  })
})

describe('unpublishItem', () => {
  it('takes back what it published, by id, with the decision recorded', async () => {
    desk = deskOf(publishedOnRequest())
    expect(await unpublish()).toEqual({
      status: 'unpublished',
      collection: 'posts',
      id: '7',
      refreshed: true,
      by: '2',
    })
    expect(desk.takeBack).toHaveBeenCalledWith('7', {
      decision: `Taken back to the review queue on request through the AI agent address (agent account 2, ${AT.toISOString()}).`,
    })
  })

  it('answers a save whose later steps failed', async () => {
    desk = deskOf(publishedOnRequest())
    desk.takeBack.mockResolvedValueOnce({ status: 'saved', slug: null, refreshed: false })
    expect(await unpublish()).toMatchObject({ status: 'unpublished', refreshed: false })
  })

  it('refuses a held suggestion, which nothing published, and changes nothing', async () => {
    expect(await unpublish()).toEqual({ refused: 'not-taken-back' })
    expect(desk.takeBack).not.toHaveBeenCalled()
  })

  it('answers a save the store refuses as its own refusal', async () => {
    desk = deskOf(publishedOnRequest())
    desk.takeBack.mockResolvedValueOnce({ status: 'refused' })
    expect(await unpublish()).toEqual({ refused: 'not-saved' })
  })
})
