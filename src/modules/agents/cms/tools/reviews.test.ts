import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import type { ReviewFlows, ReviewPacket } from '../../domain/reviewPorts'
import { REVIEWED } from '../../domain/review.fixtures'
import type { Scope } from '../../domain/scopes'
import pinned from '../../testing/reviewTools.json'
import { intelligenceSchemas } from '../../testing/intelligenceSchemas'
import { requestOf } from '../../testing/ownersDesk'
import type * as scopes from '../scopes'
import { scopesOfRequest } from '../scopes'
import { findReviewQueueTool, recordReviewTool } from './reviews'

/*
 * The reviewer's two tools at the edge (#2044): each runs only with `review`, hands its use case
 * the caller the server checked and nothing an argument says about who is calling, words every
 * refusal in fixed words and answers ids as numbers. Through the real MCP handler and Payload's
 * stores: `cms/scopes.review.payload.test.ts`. Also here: what an AI sees of them is pinned, and
 * held to the reviewer's contract in `intelligence/schemas/` (#2062).
 */

// `requireScope` and `callerOfRequest` read the request inside their own module, so they follow the mock here.
vi.mock('../scopes', async (importOriginal) => {
  const real = await importOriginal<typeof scopes>()
  const scopesOfRequest = vi.fn((_req: PayloadRequest): Scope[] => ['read', 'review'])
  const credentialOfRequest = vi.fn((_req: PayloadRequest) => 'oauth' as const)
  return {
    ...real,
    scopesOfRequest,
    credentialOfRequest,
    requireScope: (req: PayloadRequest, scope: Scope) => {
      if (!scopesOfRequest(req).includes(scope)) throw real.notAllowed()
    },
    callerOfRequest: (req: PayloadRequest) => ({
      id: String(req.user?.id),
      scopes: scopesOfRequest(req),
      credential: credentialOfRequest(req),
    }),
  }
})

const PACKET: ReviewPacket = {
  collection: 'events',
  id: '7',
  title: 'Tree lighting',
  version: '41@2026-12-14T08:00:00.000Z',
  summary: 'Lights on at the park.',
  bodyMarkdown: 'Bring a mug.',
  categoryIds: ['3'],
  coverId: '11',
  previewImageId: null,
  source: { name: 'Parks', url: 'https://example.com/parks', externalId: 'parks:1' },
  activeUntil: null,
  event: { day: '2026-12-20', timeStart: '17:00', timeEnd: null, registrationUrl: null },
}

let flows: { [Name in keyof ReviewFlows]: ReturnType<typeof vi.fn> }
const reach = () => flows as unknown as ReviewFlows
const INPUT = {
  collection: 'events',
  id: 7,
  title: 'Tree lighting',
  version: 'v',
  judgment: REVIEWED,
}

beforeEach(() => {
  vi.mocked(scopesOfRequest).mockReturnValue(['read', 'review'])
  flows = {
    findReviewQueue: vi.fn(async () => [PACKET]),
    recordReview: vi.fn(async () => ({ status: 'recorded', id: '5' })),
  }
})

const text = (answer: { content: { text: string }[] }) => JSON.parse(answer.content[0]?.text ?? '')

describe('findReviewQueue', () => {
  it('answers the packets with their ids as numbers, for the caller the server checked', async () => {
    const answer = await findReviewQueueTool(reach).handler({ limit: 3 }, requestOf())
    expect(text(answer)).toEqual({
      status: 'queue',
      items: [{ ...PACKET, id: 7, categoryIds: [3], coverId: 11 }],
    })
    expect(flows.findReviewQueue).toHaveBeenCalledWith(
      { id: '2', scopes: ['read', 'review'], credential: 'oauth' },
      3,
    )
  })

  it('reads ten when no number is named', async () => {
    await findReviewQueueTool(reach).handler({}, requestOf())
    expect(flows.findReviewQueue).toHaveBeenCalledWith(expect.anything(), 10)
  })
})

describe('recordReview', () => {
  it('passes the review on with the id as the store names it, never a reviewer it names', async () => {
    const answer = await recordReviewTool(reach).handler(INPUT, requestOf())
    expect(text(answer)).toEqual({ status: 'recorded', id: 5 })
    expect(flows.recordReview).toHaveBeenCalledWith(
      { id: '2', scopes: ['read', 'review'], credential: 'oauth' },
      { ...INPUT, id: '7' },
    )
    await expect(
      recordReviewTool(reach).handler({ ...INPUT, reviewer: 9 }, requestOf()),
    ).rejects.toThrow()
  })

  it.each([
    ['invalid', 'send collection, id, title, version and judgment'],
    ['unreadable', 'the judgment must be complete'],
    ['not-found', 'no draft with that id and that exact title is waiting'],
    ['not-separate', 'other than the one that filed it'],
    ['stale', 'the draft changed after that version was read'],
  ])('words the %s refusal in fixed words', async (refused, words) => {
    flows.recordReview.mockResolvedValue({ refused })
    await expect(recordReviewTool(reach).handler(INPUT, requestOf())).rejects.toThrow(words)
  })
})

describe('both tools', () => {
  it.each<[Scope[]]>([[['read', 'suggest']], [['read', 'publish', 'runs']], [[]]])(
    'refuse a request without review (%j) before any flow runs',
    async (held) => {
      vi.mocked(scopesOfRequest).mockReturnValue(held)
      await expect(findReviewQueueTool(reach).handler({}, requestOf())).rejects.toThrow(
        'not allowed',
      )
      await expect(recordReviewTool(reach).handler(INPUT, requestOf())).rejects.toThrow(
        'not allowed',
      )
      expect(flows.findReviewQueue).not.toHaveBeenCalled()
      expect(flows.recordReview).not.toHaveBeenCalled()
    },
  )

  it('keep the names, descriptions and inputs an AI reads', () => {
    const none = reach
    const seen = [findReviewQueueTool(none), recordReviewTool(none)].map((tool) => ({
      name: tool.name,
      description: tool.description,
      input: z.toJSONSchema(z.object(tool.parameters)),
    }))
    expect(JSON.stringify(seen)).toBe(JSON.stringify(pinned))
  })
})

describe('the reviewer’s contract in intelligence/schemas', () => {
  // The review prompt is given one queue item as its `$.draft` and sends its `$.record` to
  // recordReview as it stands, so the tools and the contract can't drift apart silently (#2062)
  const { validator: part } = intelligenceSchemas()

  it('takes every item the queue answers, an event and a post, as the review input’s draft', async () => {
    const post = {
      ...PACKET,
      collection: 'posts',
      id: '8',
      coverId: null,
      activeUntil: '2026-12-26',
      event: null,
    }
    flows.findReviewQueue.mockResolvedValue([PACKET, post])
    const { items } = text(await findReviewQueueTool(reach).handler({}, requestOf()))
    const draft = part('review-input.schema.json#/properties/draft')
    for (const item of items) expect(draft(item), JSON.stringify(draft.errors)).toBe(true)
    expect(draft({ ...items[0], filedBy: 9 })).toBe(false)
  })

  it('records exactly the arguments recordReview takes, the judgment the server reads', () => {
    const record = part('review.schema.json#/$defs/record')
    const tool = pinned.find(({ name }) => name === 'recordReview')?.input
    const schema = record.schema as { properties: object; required: string[] }
    expect(Object.keys(schema.properties).sort()).toEqual(
      Object.keys(tool?.properties ?? {}).sort(),
    )
    expect([...schema.required].sort()).toEqual([...(tool?.required ?? [])].sort())
    const sent = { ...INPUT, version: PACKET.version }
    expect(record(sent), JSON.stringify(record.errors)).toBe(true)
    expect(record({ ...sent, reviewer: 9 })).toBe(false)
  })
})
