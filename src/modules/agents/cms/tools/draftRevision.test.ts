import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { BodyReading, RichTextValue } from '@/platform/lib'
import { p } from '@/platform/lib/lexicalNodes'

import { misplacedLine } from '../../domain/pictures'
import { NOT_SAVED } from '../../domain/publishOnRequest'
import { NOT_REVISABLE, REVISION_PREFIX } from '../../domain/revision'
import { credentialOfRequest } from '../scopes'
import type * as scopes from '../scopes'
import {
  deskOf,
  heldItem,
  liveItem,
  reachOf,
  requestOf,
  type StubDesk,
  textOf,
  TITLE,
} from '../../testing/ownersDesk'
import { draftRevision } from './draftRevision'

/*
 * What `draftRevision` asks of the review desk and the area's body reader (#1873): the changes in
 * the contract's words, the search and link-preview texts following as before, and a save of a
 * draft version only. An event's day and times are in `draftRevision.schedule.test.ts`. The whole
 * call through the real MCP handler and the Payload store is in the
 * `draftRevision*.payload.test.ts` files.
 */

vi.mock('../scopes', async (importOriginal) => ({
  ...(await importOriginal<typeof scopes>()),
  scopesOfRequest: vi.fn(() => ['read', 'suggest', 'publish']),
  credentialOfRequest: vi.fn(() => 'oauth'),
}))

const NEW_BODY = textOf('Skate rental is free this week.')

let desk: StubDesk
let readBody: ReturnType<typeof vi.fn<(markdown: string) => Promise<BodyReading>>>

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(credentialOfRequest).mockReturnValue('oauth')
  desk = deskOf(liveItem())
  readBody = vi.fn(async (): Promise<BodyReading> => ({ ok: true, body: NEW_BODY }))
})

const revise = (changes: object, collection: 'posts' | 'events' = 'posts') =>
  draftRevision(
    requestOf(),
    { collection, id: 7, title: TITLE, changes } as Parameters<typeof draftRevision>[1],
    { desks: reachOf(desk), bodies: { posts: () => readBody, events: () => readBody } },
  )

/** The changes and how the one save was asked for. */
const savedWith = () => {
  expect(desk.saveDraft).toHaveBeenCalledOnce()
  const [id, changes, how] = desk.saveDraft.mock.calls[0] ?? []
  return { id, changes, how }
}

describe('who and what may be revised', () => {
  it('refuses a call without the owner’s connection before the desk reads anything', async () => {
    vi.mocked(credentialOfRequest).mockReturnValue('key')
    await expect(revise({ title: 'New' })).rejects.toMatchObject({ status: 403 })
    expect(desk.read).not.toHaveBeenCalled()
  })

  it.each([
    ['an id the store never gave', () => deskOf(null)],
    ['a suggestion nothing of which is live', () => deskOf(heldItem())],
  ])('refuses %s with one answer, and saves nothing', async (_, make) => {
    desk = make()
    await expect(revise({ title: 'New' })).rejects.toMatchObject({ message: NOT_REVISABLE })
    expect(desk.saveDraft).not.toHaveBeenCalled()
  })

  it('saves a draft version only, by id, with the decision naming the fields', async () => {
    const answer = await revise({ title: 'New title', summary: 'New card text.' })
    const { id, how } = savedWith()
    expect(id).toBe('7')
    expect(how).toEqual({
      decision: expect.stringMatching(
        new RegExp(`^${REVISION_PREFIX} \\(agent account 2, .*\\): title, summary\\.$`),
      ),
      versionOnly: true,
    })
    expect(answer).toEqual({
      status: 'revision-drafted',
      collection: 'posts',
      id: 7,
      title: 'New title',
      changed: ['title', 'summary'],
    })
  })

  it('answers the current title when the title does not change, and never the content', async () => {
    const answer = await revise({ summary: 'New card text.' })
    expect(answer).toEqual({
      status: 'revision-drafted',
      collection: 'posts',
      id: 7,
      title: TITLE,
      changed: ['summary'],
    })
  })

  it('answers a save the store refuses as its own refusal', async () => {
    desk.saveDraft.mockResolvedValueOnce({ status: 'refused' })
    await expect(revise({ title: 'New' })).rejects.toMatchObject({ message: NOT_SAVED })
  })
})

describe('the words, and the texts that follow them', () => {
  it('moves an empty or matching search title with the title', async () => {
    await revise({ title: 'New title' })
    expect(savedWith().changes).toEqual({ title: 'New title', previewTitle: 'New title' })
    desk = deskOf(liveItem({ previewTitle: ` ${TITLE} ` }))
    await revise({ title: 'New title' })
    expect(savedWith().changes).toEqual({ title: 'New title', previewTitle: 'New title' })
  })

  it('keeps a search title staff wrote on purpose', async () => {
    desk = deskOf(liveItem({ previewTitle: 'Skate at Door Creek this winter' }))
    await revise({ title: 'New title' })
    expect(savedWith().changes).toEqual({ title: 'New title' })
  })

  it('changes a post’s card text, which its link preview reads too', async () => {
    desk = deskOf(liveItem({ summary: 'Old.', previewSummary: 'Old.' }))
    await revise({ summary: 'New card text.' })
    expect(savedWith().changes).toEqual({
      summary: 'New card text.',
      previewSummary: 'New card text.',
    })
  })

  it('keeps an event’s link-preview text that staff wrote apart from its card text', async () => {
    desk = deskOf(liveItem({ summary: 'Old.', previewSummary: 'Written for search.' }))
    await revise({ summary: 'New card text.' }, 'events')
    expect(savedWith().changes).toEqual({ summary: 'New card text.' })
  })
})

describe('the body', () => {
  it('is read by the area’s own reader and saved as read', async () => {
    await revise({ bodyMarkdown: 'Skate rental is free this week.' })
    expect(readBody).toHaveBeenCalledWith('Skate rental is free this week.')
    expect(savedWith().changes).toEqual({ body: NEW_BODY })
  })

  it('is refused with the reader’s reasons, and nothing is saved', async () => {
    readBody.mockResolvedValueOnce({
      ok: false,
      problems: { refused: [{ tag: 'Chart', reason: 'A chart needs a title.' }], unread: [] },
    })
    await expect(revise({ bodyMarkdown: '<Chart />' })).rejects.toMatchObject({
      message: 'A chart needs a title.',
      status: 400,
    })
    expect(desk.saveDraft).not.toHaveBeenCalled()
  })

  it('is refused when it leaves out a block the current text holds', async () => {
    const withBlock = {
      root: {
        type: 'root',
        children: [{ type: 'block', fields: { blockType: 'mediaBlock', media: 5 } }],
      },
    } as unknown as RichTextValue
    desk = deskOf(liveItem({ body: withBlock }))
    await expect(revise({ bodyMarkdown: 'Text only.' })).rejects.toMatchObject({
      message: expect.stringContaining('leaves out a picture from the current text'),
    })
    expect(desk.saveDraft).not.toHaveBeenCalled()
  })

  it('is refused when a picture line sits where no picture can go (#1848)', async () => {
    readBody.mockResolvedValueOnce({
      ok: true,
      body: {
        root: {
          type: 'root',
          children: [
            {
              type: 'list',
              children: [
                { type: 'listitem', children: [{ type: 'text', text: '[picture: rink]' }] },
              ],
            },
          ],
        },
      } as unknown as RichTextValue,
    })
    await expect(revise({ bodyMarkdown: '- [picture: rink]' })).rejects.toMatchObject({
      message: misplacedLine('rink', 'changed', true),
      status: 400,
    })
    expect(desk.saveDraft).not.toHaveBeenCalled()
  })

  it('puts a picture in once when the new text repeats its line (#1848)', async () => {
    const placed = {
      root: {
        type: 'root',
        children: [
          {
            type: 'block',
            fields: { id: 'x', blockName: 'picture: rink', blockType: 'mediaBlock', media: 5 },
          },
        ],
      },
    } as unknown as RichTextValue
    desk = deskOf(liveItem({ body: placed }))
    readBody.mockResolvedValueOnce({
      ok: true,
      body: textOf('[picture: rink]', 'Skate rental is free.', '[picture: rink]'),
    })
    await revise({ bodyMarkdown: '[picture: rink]\n\nSkate rental is free.\n\n[picture: rink]' })
    const body = JSON.stringify((savedWith().changes as { body: unknown }).body)
    expect(body.match(/"blockName":"picture: rink"/g)).toHaveLength(1)
    expect(body).not.toContain('[picture: rink]')
  })

  it('revises a text where an older setPictures placed one picture twice (#1848)', async () => {
    const rink = (id: string) => ({
      type: 'block',
      fields: { id, blockName: 'picture: rink', blockType: 'mediaBlock', media: 5 },
    })
    const twice = {
      root: { type: 'root', children: [rink('x'), p('Middle.'), rink('y')] },
    } as unknown as RichTextValue
    desk = deskOf(liveItem({ body: twice }))
    readBody.mockResolvedValueOnce({
      ok: true,
      body: textOf('[picture: rink]', 'New middle.', '[picture: rink]'),
    })
    await revise({ bodyMarkdown: '[picture: rink]\n\nNew middle.\n\n[picture: rink]' })
    const body = JSON.stringify((savedWith().changes as { body: unknown }).body)
    expect(body.match(/"blockName":"picture: rink"/g)).toHaveLength(1)
    expect(body).toContain('"media":5')
  })

  it('changes only the links named, and refuses one the text does not have', async () => {
    const linked = {
      root: {
        type: 'root',
        children: [
          {
            type: 'paragraph',
            children: [
              {
                type: 'link',
                fields: { url: 'https://example.com/old' },
                children: [{ type: 'text', text: 'Rentals' }],
              },
            ],
          },
        ],
      },
    } as unknown as RichTextValue
    desk = deskOf(liveItem({ body: linked }))
    await revise({ replaceLinks: [{ from: 'https://example.com/old', to: '/rentals' }] })
    expect(JSON.stringify(savedWith().changes)).toContain('"url":"/rentals"')
    desk = deskOf(liveItem({ body: linked }))
    await expect(
      revise({ replaceLinks: [{ from: 'https://example.com/none', to: '/rentals' }] }),
    ).rejects.toMatchObject({ message: expect.stringContaining('replaceLinks #1') })
    expect(desk.saveDraft).not.toHaveBeenCalled()
  })
})
