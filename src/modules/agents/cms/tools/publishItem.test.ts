import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import {
  NOT_PUBLISHABLE,
  NOT_SAVED,
  NOT_TAKEN_BACK,
  NOT_YET_REFRESHED,
  ON_REQUEST_PREFIX,
} from '../../domain/publishOnRequest'
import type { RichTextValue } from '@/platform/lib'

import { misplacedLine, PICTURE_LINES_LEFT } from '../../domain/pictures'
import { checkSourceRun } from '../sourceRun'
import { credentialOfRequest, scopesOfRequest } from '../scopes'
import type * as scopes from '../scopes'
import type * as sourceRun from '../sourceRun'
import pinned from '../../testing/ownersWordTools.json'
import {
  deskOf,
  heldItem,
  publishedOnRequest,
  reachOf,
  requestOf,
  revisedItem,
  type StubDesk,
  storesOf,
  textOf,
  TITLE,
} from '../../testing/ownersDesk'
import { draftRevisionTool } from './draftRevision'
import { publishItem, publishItemTool, unpublishItem, unpublishItemTool } from './publishItem'
import { setPicturesTool } from './setPictures'
import { bodyReadersOf, desksOf } from './suggestionStores'

/*
 * What `publishItem` and `unpublishItem` ask of the review desk (#1873): the owner's connection
 * first, the review rules on what the desk read, then the one call the rules allow, with the same
 * decision and answers as before. The whole call through the real MCP handler and the Payload
 * store is `publishItem.payload.test.ts` and `publishItem.saves.payload.test.ts`. Also here: the
 * four tools an AI sees keep their names, descriptions and inputs, and each is given only its part
 * of the contract.
 */

vi.mock('../scopes', async (importOriginal) => ({
  ...(await importOriginal<typeof scopes>()),
  scopesOfRequest: vi.fn(() => ['read', 'suggest', 'publish']),
  credentialOfRequest: vi.fn(() => 'oauth'),
}))
vi.mock('../sourceRun', async (importOriginal) => ({
  ...(await importOriginal<typeof sourceRun>()),
  checkSourceRun: vi.fn(async () => 'none'),
}))

const ITEM = { collection: 'posts' as const, id: 7, title: TITLE }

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
  vi.clearAllMocks()
  vi.mocked(credentialOfRequest).mockReturnValue('oauth')
  vi.mocked(scopesOfRequest).mockReturnValue(['read', 'suggest', 'publish'])
  desk = deskOf(heldItem())
})

const publish = (args: object = {}) => publishItem(requestOf(), { ...ITEM, ...args }, reachOf(desk))

describe('the owner’s connection comes first', () => {
  it.each([
    ['an API key', () => vi.mocked(credentialOfRequest).mockReturnValue('key')],
    ['no publish scope', () => vi.mocked(scopesOfRequest).mockReturnValue(['read', 'suggest'])],
  ])('refuses %s before the desk reads anything', async (_, set) => {
    set()
    await expect(publish()).rejects.toMatchObject({ status: 403 })
    await expect(unpublishItem(requestOf(), ITEM, reachOf(desk))).rejects.toMatchObject({
      status: 403,
    })
    expect(desk.read).not.toHaveBeenCalled()
    expect(desk.publish).not.toHaveBeenCalled()
    expect(desk.takeBack).not.toHaveBeenCalled()
  })
})

describe('publishItem', () => {
  it('publishes a held suggestion, approved, by its id, and answers its live link', async () => {
    const answer = await publish()
    expect(desk.read).toHaveBeenCalledWith('7')
    expect(desk.publish).toHaveBeenCalledWith('7', {
      decision: expect.stringMatching(new RegExp(`^${ON_REQUEST_PREFIX} \\(agent account 2, `)),
      approve: true,
    })
    expect(answer).toMatchObject({ status: 'published', collection: 'posts', id: 7 })
    expect(answer.url).toMatch(/\/posts\/door-creek-skating$/)
  })

  it('records the run it was reviewed from only when the run may be named', async () => {
    vi.mocked(checkSourceRun).mockResolvedValueOnce('record')
    await publish({ sourceRunId: 'scout-1' })
    expect(desk.publish.mock.calls[0]?.[1]).toMatchObject({ sourceRunId: 'scout-1' })
  })

  it('refuses a run the caller may not name with its one answer, and publishes nothing', async () => {
    vi.mocked(checkSourceRun).mockResolvedValueOnce('refuse')
    await expect(publish({ sourceRunId: 'theirs' })).rejects.toMatchObject({
      message: NOT_PUBLISHABLE,
      status: 400,
    })
    expect(desk.publish).not.toHaveBeenCalled()
  })

  it('makes a pending revision live without approving it or naming a run', async () => {
    desk = deskOf(revisedItem())
    vi.mocked(checkSourceRun).mockResolvedValueOnce('record')
    await publish({ title: `${TITLE} (revised)`, sourceRunId: 'scout-1' })
    const how = desk.publish.mock.calls[0]?.[1]
    expect(how).toEqual({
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
    await expect(publish()).rejects.toMatchObject({ message: NOT_PUBLISHABLE, status: 400 })
    expect(desk.publish).not.toHaveBeenCalled()
  })

  it('refuses a text that still has a picture line', async () => {
    desk = deskOf(heldItem({ body: textOf('Intro.', '[picture: door-creek]') }))
    await expect(publish()).rejects.toMatchObject({ message: PICTURE_LINES_LEFT })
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
    await expect(publish({ title })).rejects.toMatchObject({
      message: misplacedLine('door-creek', 'published', revision),
      status: 400,
    })
    expect(desk.publish).not.toHaveBeenCalled()
  })

  it('answers a save the store refuses as its own refusal', async () => {
    desk.publish.mockResolvedValueOnce({ status: 'refused' })
    await expect(publish()).rejects.toMatchObject({ message: NOT_SAVED, status: 400 })
  })

  it('answers no link when no slug is known', async () => {
    desk = deskOf({ ...heldItem(), slug: null })
    desk.publish.mockResolvedValueOnce({ status: 'saved', slug: null, refreshed: true })
    expect((await publish()).url).toBeNull()
  })
})

describe('unpublishItem', () => {
  it('takes back what it published, by id, with the decision recorded', async () => {
    desk = deskOf(publishedOnRequest())
    const answer = await unpublishItem(requestOf(), ITEM, reachOf(desk))
    expect(desk.takeBack).toHaveBeenCalledWith('7', {
      decision: expect.stringMatching(/^Taken back to the review queue on request /),
    })
    expect(answer).toEqual({ status: 'unpublished', collection: 'posts', id: 7 })
  })

  it('notes a save whose later steps failed', async () => {
    desk = deskOf(publishedOnRequest())
    desk.takeBack.mockResolvedValueOnce({ status: 'saved', slug: null, refreshed: false })
    expect(await unpublishItem(requestOf(), ITEM, reachOf(desk))).toMatchObject({
      note: NOT_YET_REFRESHED,
    })
  })

  it('refuses a held suggestion, which nothing published, and changes nothing', async () => {
    await expect(unpublishItem(requestOf(), ITEM, reachOf(desk))).rejects.toMatchObject({
      message: NOT_TAKEN_BACK,
    })
    expect(desk.takeBack).not.toHaveBeenCalled()
  })

  it('answers a save the store refuses as its own refusal', async () => {
    desk = deskOf(publishedOnRequest())
    desk.takeBack.mockResolvedValueOnce({ status: 'refused' })
    await expect(unpublishItem(requestOf(), ITEM, reachOf(desk))).rejects.toMatchObject({
      message: NOT_SAVED,
    })
  })
})

describe('each tool is given only its part of the contract', () => {
  it('picks the desk of the collection named', async () => {
    const events = deskOf(heldItem())
    await publishItem(requestOf(), { ...ITEM, collection: 'events' }, reachOf(events))
    const posts = deskOf(heldItem())
    const stores = storesOf(posts, events)
    await publishItem(requestOf(), ITEM, desksOf(stores, ['read', 'publish']))
    expect(posts.publish).toHaveBeenCalledOnce()
    expect(events.publish).toHaveBeenCalledOnce()
  })

  it('gives a tool the named desk methods and nothing else, never the intake', () => {
    const stores = storesOf(deskOf(heldItem()), deskOf(heldItem()))
    const reach = desksOf(stores, ['read', 'publish'])
    for (const collection of ['posts', 'events'] as const) {
      const part = reach[collection](requestOf())
      expect(Object.keys(part).sort()).toEqual(['publish', 'read'])
    }
    expect(Object.keys(desksOf(stores, ['read', 'saveDraft']).posts(requestOf())).sort()).toEqual([
      'read',
      'saveDraft',
    ])
    expect(typeof bodyReadersOf(stores).posts(requestOf())).toBe('function')
  })
})

describe('the tools an AI sees', () => {
  it('keep their names, descriptions and inputs, byte for byte', () => {
    const stub = {} as never
    const tools = [
      publishItemTool(stub),
      unpublishItemTool(stub),
      setPicturesTool(stub),
      draftRevisionTool(stub),
    ]
    const seen = tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input: z.toJSONSchema(z.object(tool.parameters)),
    }))
    expect(JSON.stringify(seen)).toBe(JSON.stringify(pinned))
  })

  it('answer one line of JSON', async () => {
    const answer = await publishItemTool(reachOf(desk)).handler({ ...ITEM }, requestOf())
    expect(answer.content[0]?.text).toMatch(
      /^\{"status":"published","collection":"posts","id":7,"url":"[^"]+"\}$/,
    )
  })
})
