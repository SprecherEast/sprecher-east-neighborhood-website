import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import type { Caller } from '../../domain/caller'
import type { OwnersWordFlows, OwnersWordRefusal } from '../../domain/ownersWordPorts'
import { NOT_A_HELD_DRAFT, PICTURE_LINES_LEFT } from '../../domain/pictures'
import {
  NOT_PUBLISHABLE,
  NOT_SAVED,
  NOT_TAKEN_BACK,
  NOT_YET_REFRESHED,
} from '../../domain/publishOnRequest'
import { END_NEXT_DAY, NOT_REVISABLE } from '../../domain/revision'
import pinned from '../../testing/ownersWordTools.json'
import { deskOf, heldItem, requestOf, storesOf, TITLE } from '../../testing/ownersDesk'
import type { OwnersWordFlowsFor } from '../flows'
import { flowsOf } from '../flows'
import { callerOfRequest } from '../scopes'
import type * as scopes from '../scopes'
import { draftRevisionTool } from './draftRevision'
import {
  publishItem,
  publishItemTool,
  refusalOf,
  unpublishItem,
  unpublishItemTool,
} from './publishItem'
import { setPicturesTool } from './setPictures'
import { bodyReadersOf, desksOf } from './suggestionStores'

/*
 * The edge of `publishItem` and `unpublishItem` (#1934): it reads the input, hands the flow the
 * caller the server checked, never anything from the arguments, and words the flow's answer and
 * each refusal exactly as the tools did before the flows moved. The order of the checks is the use
 * cases' (`application/ownersWord/*.test.ts`); the whole call through the real MCP handler and the
 * Payload store is `publishItem.payload.test.ts` and `publishItem.saves.payload.test.ts`. Also here:
 * the four tools an AI sees keep their names, descriptions and inputs, and a desk part holds only
 * the methods named.
 */

vi.mock('../scopes', async (importOriginal) => ({
  ...(await importOriginal<typeof scopes>()),
  callerOfRequest: vi.fn(),
}))

/** The owner's connection, as the server checked it on the request. */
const OWNER: Caller = { id: '2', scopes: ['read', 'suggest', 'publish'], credential: 'oauth' }
const ITEM = { collection: 'posts' as const, id: 7, title: TITLE }
const SLUG = 'door-creek-skating'

let flows: { [Name in keyof OwnersWordFlows]: ReturnType<typeof vi.fn<OwnersWordFlows[Name]>> }
const flowsFor = (() => flows) as unknown as OwnersWordFlowsFor

beforeEach(() => {
  vi.mocked(callerOfRequest).mockReturnValue(OWNER)
  flows = {
    publishItem: vi.fn(async (_caller, { collection, id }) => ({
      status: 'published' as const,
      collection,
      id,
      slug: SLUG,
      by: OWNER.id,
    })),
    unpublishItem: vi.fn(async (_caller, { collection, id }) => ({
      status: 'unpublished' as const,
      collection,
      id,
      refreshed: true,
      by: OWNER.id,
    })),
    draftRevision: vi.fn(),
    setPictures: vi.fn(),
  }
})

const publish = (args: object = {}) =>
  publishItem(requestOf(), { ...ITEM, ...args }, flowsOf(flowsFor, ['publishItem']))
const unpublish = () => unpublishItem(requestOf(), ITEM, flowsOf(flowsFor, ['unpublishItem']))

describe('publishItem', () => {
  it('hands the flow the checked caller and the item by its id, and answers its live link', async () => {
    const answer = await publish({ sourceRunId: 'scout-1' })
    expect(flows.publishItem).toHaveBeenCalledWith(OWNER, {
      collection: 'posts',
      id: '7',
      title: TITLE,
      sourceRunId: 'scout-1',
    })
    expect(answer).toMatchObject({ status: 'published', collection: 'posts', id: 7 })
    expect(answer.url).toMatch(new RegExp(`^https?://[^/]+/posts/${SLUG}$`))
  })

  it('answers the address of the collection named', async () => {
    const answer = await publish({ collection: 'events' })
    expect(answer.url).toMatch(new RegExp(`/events/${SLUG}$`))
  })

  it('answers no link when no slug is known', async () => {
    flows.publishItem.mockResolvedValueOnce({
      status: 'published',
      collection: 'posts',
      id: '7',
      slug: null,
      by: OWNER.id,
    })
    expect((await publish()).url).toBeNull()
  })
})

describe('unpublishItem', () => {
  it('hands the flow the checked caller and the item, and answers what it took back', async () => {
    expect(await unpublish()).toEqual({ status: 'unpublished', collection: 'posts', id: 7 })
    expect(flows.unpublishItem).toHaveBeenCalledWith(OWNER, {
      collection: 'posts',
      id: '7',
      title: TITLE,
    })
  })

  it('notes a save whose later steps failed', async () => {
    flows.unpublishItem.mockResolvedValueOnce({
      status: 'unpublished',
      collection: 'posts',
      id: '7',
      refreshed: false,
      by: OWNER.id,
    })
    expect(await unpublish()).toMatchObject({ note: NOT_YET_REFRESHED })
  })
})

describe('each refusal keeps its status and words', () => {
  it.each<[OwnersWordRefusal, number, string]>([
    [{ refused: 'not-allowed' }, 403, 'This AI agent is not allowed to do that.'],
    [{ refused: 'not-publishable' }, 400, NOT_PUBLISHABLE],
    [{ refused: 'not-taken-back' }, 400, NOT_TAKEN_BACK],
    [{ refused: 'not-revisable' }, 400, NOT_REVISABLE],
    [{ refused: 'not-a-held-draft' }, 400, NOT_A_HELD_DRAFT],
    [{ refused: 'picture-line', problem: PICTURE_LINES_LEFT }, 400, PICTURE_LINES_LEFT],
    [{ refused: 'changes', problem: END_NEXT_DAY }, 400, END_NEXT_DAY],
    [
      { refused: 'pictures', problem: 'Nothing was changed: no such picture.' },
      400,
      'Nothing was changed: no such picture.',
    ],
    [
      {
        refused: 'body',
        problems: { refused: [{ tag: 'Chart', reason: 'A chart needs a title.' }], unread: [] },
      },
      400,
      'A chart needs a title.',
    ],
    [{ refused: 'not-saved' }, 400, NOT_SAVED],
  ])('%o', async (refusal, status, message) => {
    expect(refusalOf(refusal)).toMatchObject({ status, message })
    flows.publishItem.mockResolvedValueOnce(refusal)
    flows.unpublishItem.mockResolvedValueOnce(refusal)
    await expect(publish()).rejects.toMatchObject({ status, message })
    await expect(unpublish()).rejects.toMatchObject({ status, message })
  })

  it('hands the flow no caller when the request has none, and words its refusal', async () => {
    vi.mocked(callerOfRequest).mockReturnValue(null)
    flows.publishItem.mockResolvedValueOnce({ refused: 'not-allowed' })
    await expect(publish()).rejects.toMatchObject({ status: 403 })
    expect(flows.publishItem).toHaveBeenCalledWith(null, expect.anything())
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

  it('take who is calling only from the checked credential, never from the arguments', async () => {
    const { handler } = publishItemTool(flowsOf(flowsFor, ['publishItem']))
    await expect(
      handler({ ...ITEM, agentId: 1, scopes: ['publish'] }, requestOf()),
    ).rejects.toThrow()
    expect(flows.publishItem).not.toHaveBeenCalled()
    await handler({ ...ITEM }, requestOf())
    expect(flows.publishItem.mock.calls[0]?.[0]).toBe(OWNER)
  })

  it('log each publish and take-back with the item and the account', async () => {
    const req = requestOf()
    await publishItem(req, ITEM, flowsOf(flowsFor, ['publishItem']))
    await unpublishItem(req, ITEM, flowsOf(flowsFor, ['unpublishItem']))
    expect(vi.mocked(req.payload.logger.info).mock.calls).toEqual([
      ['Published on request: posts 7 by agent account 2'],
      ['Taken back on request: posts 7 by agent account 2'],
    ])
  })

  it('answer one line of JSON', async () => {
    const tool = publishItemTool(flowsOf(flowsFor, ['publishItem']))
    const answer = await tool.handler({ ...ITEM }, requestOf())
    expect(answer.content[0]?.text).toMatch(
      /^\{"status":"published","collection":"posts","id":7,"url":"[^"]+"\}$/,
    )
  })
})

describe('a desk part holds only the methods named', () => {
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
