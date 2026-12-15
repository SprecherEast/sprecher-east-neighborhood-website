import { beforeEach, describe, expect, it, vi } from 'vitest'

import { NOT_SAVED } from '../../domain/publishOnRequest'
import type { RichTextValue } from '@/platform/lib'

import { misplacedLine, NOT_A_HELD_DRAFT, type LibraryPicture } from '../../domain/pictures'
import { credentialOfRequest } from '../scopes'
import type * as scopes from '../scopes'
import type * as suggest from './submitSuggestion'
import {
  deskOf,
  heldItem,
  liveItem,
  reachOf,
  requestOf,
  revisedItem,
  type StubDesk,
  textOf,
  TITLE,
} from '../../testing/ownersDesk'
import { categoryImage } from './submitSuggestion'
import { setPictures } from './setPictures'

/*
 * What `setPictures` asks of the review desk (#1873): the cover and the link-preview picture in the
 * contract's words, the text with its pictures placed, and a save that is a draft version only on a
 * revision. The whole call through the real MCP handler, the library and the Payload store is
 * `setPictures.payload.test.ts` and `draftRevision.pictures.payload.test.ts`.
 */

vi.mock('../scopes', async (importOriginal) => ({
  ...(await importOriginal<typeof scopes>()),
  scopesOfRequest: vi.fn(() => ['read', 'suggest', 'publish']),
  credentialOfRequest: vi.fn(() => 'oauth'),
}))
vi.mock('./submitSuggestion', async (importOriginal) => ({
  ...(await importOriginal<typeof suggest>()),
  categoryImage: vi.fn(async () => 20),
}))

const picture = (name: string): LibraryPicture => ({
  name,
  file: `${name}.jpg`,
  alt: name,
  license: 'own',
})
const MEDIA: Record<string, number> = { 'door-creek': 31, rink: 32 }
vi.mock('./pictureLibrary', () => ({
  readLibrary: vi.fn(async () => [picture('door-creek'), picture('rink')]),
  mediaFor: vi.fn(async (_req: unknown, { name }: LibraryPicture) => MEDIA[name]),
}))

/** A text whose picture line sits in a quote, where no picture can go. */
const QUOTED = {
  root: {
    type: 'root',
    children: [{ type: 'quote', children: [{ type: 'text', text: '[picture: rink]' }] }],
  },
} as unknown as RichTextValue

let desk: StubDesk

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(credentialOfRequest).mockReturnValue('oauth')
  desk = deskOf(heldItem({ body: textOf('Intro.', '[picture: rink]') }))
})

const set = (pictures: string[], title = TITLE) =>
  setPictures(requestOf(), { collection: 'events', id: 7, title, pictures }, reachOf(desk))

const savedWith = () => {
  expect(desk.saveDraft).toHaveBeenCalledOnce()
  const [id, changes, how] = desk.saveDraft.mock.calls[0] ?? []
  return { id, changes: changes as Record<string, unknown>, how }
}

describe('who and what may get pictures', () => {
  it('refuses a call without the owner’s connection before the desk reads anything', async () => {
    vi.mocked(credentialOfRequest).mockReturnValue('key')
    await expect(set(['door-creek', 'rink'])).rejects.toMatchObject({ status: 403 })
    expect(desk.read).not.toHaveBeenCalled()
  })

  it.each([
    ['an id the store never gave', () => deskOf(null)],
    ['a live item with nothing pending', () => deskOf(liveItem())],
  ])('refuses %s with one answer, and saves nothing', async (_, make) => {
    desk = make()
    await expect(set([])).rejects.toMatchObject({ message: NOT_A_HELD_DRAFT })
    expect(desk.saveDraft).not.toHaveBeenCalled()
  })

  it('refuses a plan the text does not match, and saves nothing', async () => {
    await expect(set(['door-creek'])).rejects.toMatchObject({
      message: expect.stringContaining('[picture: rink]'),
    })
    expect(desk.saveDraft).not.toHaveBeenCalled()
  })

  it.each([
    ['a held suggestion, sending it to staff', () => heldItem({ body: QUOTED }), TITLE, false],
    [
      'a revision, sending it to draftRevision',
      () => revisedItem(`${TITLE} (revised)`, { body: QUOTED }),
      `${TITLE} (revised)`,
      true,
    ],
  ])('refuses a line no picture can go in, on %s (#1848)', async (_, make, title, revision) => {
    desk = deskOf(make())
    await expect(set(['door-creek', 'rink'], title)).rejects.toMatchObject({
      message: misplacedLine('rink', 'changed', revision),
      status: 400,
    })
    expect(desk.saveDraft).not.toHaveBeenCalled()
  })

  it('answers a save the store refuses as its own refusal', async () => {
    desk.saveDraft.mockResolvedValueOnce({ status: 'refused' })
    await expect(set(['door-creek', 'rink'])).rejects.toMatchObject({ message: NOT_SAVED })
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
      decision: expect.stringMatching(
        /^Pictures set on request .*: cover door-creek; in the text: rink\.$/,
      ),
      versionOnly: false,
    })
    expect(answer).toEqual({
      status: 'pictures-set',
      collection: 'events',
      id: 7,
      cover: 'door-creek',
      inText: ['rink'],
    })
  })

  it('gets a picture once when its line is repeated, the later line taken out (#1848)', async () => {
    desk = deskOf(heldItem({ body: textOf('[picture: rink]', 'Middle.', '[picture: rink]') }))
    const answer = await set(['door-creek', 'rink'])
    const body = JSON.stringify(savedWith().changes.body)
    expect(body.match(/"blockName":"picture: rink"/g)).toHaveLength(1)
    expect(body).not.toContain('[picture: rink]')
    expect(answer).toMatchObject({ inText: ['rink'] })
  })

  it('gets its category’s picture back when the pictures are taken out', async () => {
    desk = deskOf(heldItem({ categoryIds: ['3', '4'] }))
    await set([])
    expect(categoryImage).toHaveBeenCalledWith(expect.anything(), [3, 4])
    expect(savedWith().changes).toMatchObject({ coverId: '20', previewImageId: '20' })
  })
})

describe('a pending revision', () => {
  it('saves a draft version only, so the live version stays up', async () => {
    desk = deskOf(revisedItem())
    await set(['door-creek'], `${TITLE} (revised)`)
    expect(savedWith().how).toMatchObject({ versionOnly: true })
  })

  it('gets the live cover and link-preview picture back when the pictures are taken out', async () => {
    desk = deskOf(revisedItem())
    await set([], `${TITLE} (revised)`)
    expect(savedWith().changes).toMatchObject({ coverId: '11', previewImageId: '12' })
    expect(categoryImage).not.toHaveBeenCalled()
  })
})
