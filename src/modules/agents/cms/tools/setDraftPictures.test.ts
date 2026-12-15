import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { NOT_OWN_DRAFT } from '../../domain/draftPictures'
import type { DraftPictureFlows } from '../../domain/draftPicturePorts'
import { NOT_SAVED } from '../../domain/publishOnRequest'
import type { Scope } from '../../domain/scopes'
import pinned from '../../testing/draftPicturesTools.json'
import { requestOf, TITLE } from '../../testing/ownersDesk'
import type * as scopes from '../scopes'
import { scopesOfRequest } from '../scopes'
import { setDraftPicturesTool } from './setDraftPictures'

/*
 * `setDraftPictures` at the edge (#2044): it runs only with `suggest`, hands its use case the caller
 * the server checked, and words each refusal. The rules are the use case's
 * (`application/pictures/setDraftPictures.test.ts`); the whole call through the real MCP handler
 * is `setDraftPictures.payload.test.ts`. Also here: what an AI sees of it is pinned.
 */

// `requireScope` and `callerOfRequest` read the request inside their own module, so they follow the mock here.
vi.mock('../scopes', async (importOriginal) => {
  const real = await importOriginal<typeof scopes>()
  const scopesOfRequest = vi.fn((_req: PayloadRequest): Scope[] => ['read', 'suggest'])
  const credentialOfRequest = vi.fn((_req: PayloadRequest) => 'key' as const)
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

const ARGS = { collection: 'posts', id: 7, title: TITLE, pictures: ['cover-a'] }
let place: ReturnType<typeof vi.fn>
const reach = () => ({ setDraftPictures: place }) as unknown as DraftPictureFlows

beforeEach(() => {
  vi.mocked(scopesOfRequest).mockReturnValue(['read', 'suggest'])
  place = vi.fn(async () => ({
    status: 'pictures-set',
    collection: 'posts',
    id: '7',
    cover: 'cover-a',
    inText: [],
  }))
})

describe('setDraftPictures', () => {
  it('places them for the caller the server checked, and answers the id as a number', async () => {
    const answer = await setDraftPicturesTool(reach).handler(ARGS, requestOf())
    expect(JSON.parse(answer.content[0]?.text ?? '')).toEqual({
      status: 'pictures-set',
      collection: 'posts',
      id: 7,
      cover: 'cover-a',
      inText: [],
    })
    expect(place).toHaveBeenCalledWith(
      { id: '2', scopes: ['read', 'suggest'], credential: 'key' },
      { ...ARGS, id: '7' },
    )
  })

  it.each([
    [{ refused: 'not-found' }, NOT_OWN_DRAFT],
    [{ refused: 'not-saved' }, NOT_SAVED],
    [{ refused: 'pictures', problem: 'Nothing was changed: no such picture.' }, 'no such picture'],
  ])('words the refusal %j', async (refusal, words) => {
    place.mockResolvedValue(refusal)
    await expect(setDraftPicturesTool(reach).handler(ARGS, requestOf())).rejects.toThrow(words)
  })

  it.each<[Scope[]]>([[['read', 'review']], [['read', 'publish']], [[]]])(
    'refuses a request without suggest (%j) before the flow runs',
    async (held) => {
      vi.mocked(scopesOfRequest).mockReturnValue(held)
      await expect(setDraftPicturesTool(reach).handler(ARGS, requestOf())).rejects.toThrow(
        'not allowed',
      )
      expect(place).not.toHaveBeenCalled()
    },
  )

  it('keeps the name, description and input an AI reads', () => {
    const tool = setDraftPicturesTool(reach)
    const seen = [
      {
        name: tool.name,
        description: tool.description,
        input: z.toJSONSchema(z.object(tool.parameters)),
      },
    ]
    expect(JSON.stringify(seen)).toBe(JSON.stringify(pinned))
  })
})
