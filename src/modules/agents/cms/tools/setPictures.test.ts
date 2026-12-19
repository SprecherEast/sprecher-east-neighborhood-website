import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Caller } from '../../domain/caller'
import type { OwnersWordFlows } from '../../domain/ownersWordPorts'
import { NOT_A_HELD_DRAFT } from '../../domain/pictures'
import { requestOf, TITLE } from '../../testing/ownersDesk'
import { flowsOf, type OwnersWordFlowsFor } from '../flows'
import { callerOfRequest } from '../scopes'
import type * as scopes from '../scopes'
import { setPictures, setPicturesTool } from './setPictures'

/*
 * The edge of `setPictures` (#1935): it reads the arguments, hands the flow the caller the server
 * checked, never anything from the arguments, and words the flow's answer as the tool did before
 * the flow moved; each refusal's words are `publishItem.test.ts`'s table. The flow itself:
 * `application/ownersWord/setPictures.test.ts`; the whole call through the real MCP handler, the
 * library and the Payload store: `setPictures.payload.test.ts`.
 */

vi.mock('../scopes', async (importOriginal) => ({
  ...(await importOriginal<typeof scopes>()),
  callerOfRequest: vi.fn(),
}))

const OWNER: Caller = { id: '2', scopes: ['read', 'suggest', 'publish'], credential: 'oauth' }
const ITEM = { collection: 'events' as const, id: 7, title: TITLE }

let place: ReturnType<typeof vi.fn<OwnersWordFlows['setPictures']>>
const reach = flowsOf((() => ({ setPictures: place })) as unknown as OwnersWordFlowsFor, [
  'setPictures',
])

beforeEach(() => {
  vi.mocked(callerOfRequest).mockReturnValue(OWNER)
  place = vi.fn(async (_caller, { collection, id, pictures }) => ({
    status: 'pictures-set' as const,
    collection,
    id,
    cover: pictures[0] ?? null,
    inText: pictures.slice(1),
    by: OWNER.id,
  }))
})

describe('setPictures', () => {
  it('hands the flow the checked caller and the item by its id, and answers what it placed', async () => {
    const answer = await setPictures(
      requestOf(),
      { ...ITEM, pictures: ['door-creek', 'rink'] },
      reach,
    )
    expect(place).toHaveBeenCalledWith(OWNER, {
      collection: 'events',
      id: '7',
      title: TITLE,
      pictures: ['door-creek', 'rink'],
    })
    expect(answer).toEqual({
      status: 'pictures-set',
      collection: 'events',
      id: 7,
      cover: 'door-creek',
      inText: ['rink'],
    })
  })

  it('logs what it placed, or none', async () => {
    const req = requestOf()
    await setPictures(req, { ...ITEM, pictures: ['door-creek', 'rink'] }, reach)
    await setPictures(req, { ...ITEM, pictures: [] }, reach)
    expect(vi.mocked(req.payload.logger.info).mock.calls).toEqual([
      ['Pictures set on request: events 7 by agent account 2: door-creek, rink'],
      ['Pictures set on request: events 7 by agent account 2: none'],
    ])
  })

  it('throws the flow’s refusal in its words', async () => {
    place.mockResolvedValueOnce({ refused: 'not-a-held-draft' })
    await expect(setPictures(requestOf(), { ...ITEM, pictures: [] }, reach)).rejects.toMatchObject({
      status: 400,
      message: NOT_A_HELD_DRAFT,
    })
  })
})

describe('the tool', () => {
  it.each([
    ['a name the library could never hold', { ...ITEM, pictures: ['../etc/passwd'] }],
    ['who is calling, in the arguments', { ...ITEM, pictures: [], agentId: 1 }],
  ])('refuses %s before the flow runs', async (_, args) => {
    await expect(setPicturesTool(reach).handler(args, requestOf())).rejects.toThrow()
    expect(place).not.toHaveBeenCalled()
  })

  it('answers one line of JSON', async () => {
    const answer = await setPicturesTool(reach).handler({ ...ITEM, pictures: [] }, requestOf())
    expect(answer.content[0]?.text).toBe(
      '{"status":"pictures-set","collection":"events","id":7,"cover":null,"inText":[]}',
    )
  })
})
