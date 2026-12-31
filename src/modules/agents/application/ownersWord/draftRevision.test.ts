import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { BodyReading, RichTextValue } from '@/platform/lib'
import { p } from '@/platform/lib/lexicalNodes'

import type { Caller } from '../../domain/caller'
import type { RevisionChanges, RevisionRequest } from '../../domain/ownersWordPorts'
import { misplacedLine } from '../../domain/pictures'
import { linksNotFound, NOT_REVISABLE, REVISION_PREFIX, textLeavesOut } from '../../domain/revision'
import { deskOf, heldItem, liveItem, type StubDesk, textOf, TITLE } from '../../testing/ownersDesk'
import { draftRevision } from './draftRevision'

/*
 * A revision of a live item on the owner's word (#1488, #1935), on stubbed desks that record every
 * call: the owner's connection before any read, the item by its exact live title, then the changes
 * in the contract's words (the search and link-preview texts following as before, the new text read
 * by the area's own reader), and one save of a draft version only. Every refusal is a value and
 * saves nothing. An event's day and times: `draftRevision.schedule.test.ts`. The whole call through
 * the real MCP handler and the Payload store: `cms/tools/draftRevision*.payload.test.ts`.
 */

const OWNER: Caller = { id: '2', scopes: ['read', 'suggest', 'publish'], credential: 'oauth' }
const AT = new Date('2026-12-14T09:00:00.000Z')
const NEW_BODY = textOf('Skate rental is free this week.')

let posts: StubDesk
let events: StubDesk
let readBody: ReturnType<typeof vi.fn<(markdown: string) => Promise<BodyReading>>>

beforeEach(() => {
  posts = deskOf(liveItem())
  events = deskOf(liveItem())
  readBody = vi.fn(async (): Promise<BodyReading> => ({ ok: true, body: NEW_BODY }))
})

const revise = (
  changes: RevisionChanges,
  extra: Partial<RevisionRequest> = {},
  caller: Caller | null = OWNER,
) =>
  draftRevision(
    { desks: { posts, events }, bodies: { posts: readBody, events: readBody } },
    caller,
    { collection: 'posts', id: '7', title: TITLE, changes, ...extra },
    AT,
    () => 'block-1',
  )

/** The changes and how the one save was asked for, on `desk`. */
const savedWith = (desk: StubDesk = posts) => {
  expect(desk.saveDraft).toHaveBeenCalledOnce()
  const [id, changes, how] = desk.saveDraft.mock.calls[0] ?? []
  return { id, changes, how }
}

describe('who and what may be revised', () => {
  it.each([
    ['no caller', null],
    ['an API key, whatever its scopes', { ...OWNER, credential: 'key' as const }],
    ['a caller the server recorded no credential for', { ...OWNER, credential: null }],
    ['an OAuth caller without publish', { ...OWNER, scopes: ['read', 'suggest'] as const }],
  ])('refuses %s before the desk reads anything', async (_, caller) => {
    expect(await revise({ title: 'New' }, {}, caller)).toEqual({ refused: 'not-allowed' })
    expect(posts.read).not.toHaveBeenCalled()
    expect(readBody).not.toHaveBeenCalled()
  })

  it.each([
    ['an id the store never gave', () => deskOf(null)],
    ['a suggestion nothing of which is live', () => deskOf(heldItem())],
  ])('refuses %s with one answer, and saves nothing', async (_, make) => {
    posts = make()
    expect(await revise({ title: 'New' })).toEqual({ refused: 'not-revisable' })
    expect(NOT_REVISABLE).toMatch(/^Nothing was changed/)
    expect(posts.saveDraft).not.toHaveBeenCalled()
  })

  it('refuses a title other than the live one', async () => {
    expect(await revise({ title: 'New' }, { title: 'Another title' })).toEqual({
      refused: 'not-revisable',
    })
    expect(posts.saveDraft).not.toHaveBeenCalled()
  })

  it('saves a draft version only, by id, with the decision naming the caller and the fields', async () => {
    const answer = await revise({ title: 'New title', summary: 'New card text.' })
    const { id, how } = savedWith()
    expect(id).toBe('7')
    expect(how).toEqual({
      decision: `${REVISION_PREFIX} (agent account 2, ${AT.toISOString()}): title, summary.`,
      versionOnly: true,
      version: 'v2',
    })
    expect(answer).toEqual({
      status: 'revision-drafted',
      collection: 'posts',
      id: '7',
      title: 'New title',
      changed: ['title', 'summary'],
      differsFromLive: [],
      by: '2',
    })
    expect(events.read).not.toHaveBeenCalled()
  })

  it('answers the current title when the title does not change, and never the content', async () => {
    expect(await revise({ summary: 'New card text.' })).toEqual({
      status: 'revision-drafted',
      collection: 'posts',
      id: '7',
      title: TITLE,
      changed: ['summary'],
      differsFromLive: [],
      by: '2',
    })
  })

  it('answers a save the store refuses as its own refusal', async () => {
    posts.saveDraft.mockResolvedValueOnce({ status: 'refused' })
    expect(await revise({ title: 'New' })).toEqual({ refused: 'not-saved' })
  })
})

describe('the words, and the texts that follow them', () => {
  it('moves an empty or matching search title with the title', async () => {
    await revise({ title: 'New title' })
    expect(savedWith().changes).toEqual({ title: 'New title', previewTitle: 'New title' })
    posts = deskOf(liveItem({ previewTitle: ` ${TITLE} ` }))
    await revise({ title: 'New title' })
    expect(savedWith().changes).toEqual({ title: 'New title', previewTitle: 'New title' })
  })

  it('keeps a search title staff wrote on purpose', async () => {
    posts = deskOf(liveItem({ previewTitle: 'Skate at Door Creek this winter' }))
    await revise({ title: 'New title' })
    expect(savedWith().changes).toEqual({ title: 'New title' })
  })

  it('changes a post’s card text, which its link preview reads too', async () => {
    posts = deskOf(liveItem({ summary: 'Old.', previewSummary: 'Old.' }))
    await revise({ summary: 'New card text.' })
    expect(savedWith().changes).toEqual({
      summary: 'New card text.',
      previewSummary: 'New card text.',
    })
  })

  it('keeps an event’s link-preview text that staff wrote apart from its card text', async () => {
    events = deskOf(liveItem({ summary: 'Old.', previewSummary: 'Written for search.' }))
    await revise({ summary: 'New card text.' }, { collection: 'events' })
    expect(savedWith(events).changes).toEqual({ summary: 'New card text.' })
    expect(posts.saveDraft).not.toHaveBeenCalled()
  })
})

describe('the body', () => {
  it('is read by the area’s own reader and saved as read', async () => {
    await revise({ bodyMarkdown: 'Skate rental is free this week.' })
    expect(readBody).toHaveBeenCalledWith('Skate rental is free this week.')
    expect(savedWith().changes).toEqual({ body: NEW_BODY })
  })

  it('is refused with the reader’s problems, and nothing is saved', async () => {
    const problems = { refused: [{ tag: 'Chart', reason: 'A chart needs a title.' }], unread: [] }
    readBody.mockResolvedValueOnce({ ok: false, problems })
    expect(await revise({ bodyMarkdown: '<Chart />' })).toEqual({ refused: 'body', problems })
    expect(posts.saveDraft).not.toHaveBeenCalled()
  })

  it('is refused when it leaves out a block the current text holds', async () => {
    const withBlock = {
      root: {
        type: 'root',
        children: [{ type: 'block', fields: { blockType: 'mediaBlock', media: 5 } }],
      },
    } as unknown as RichTextValue
    posts = deskOf(liveItem({ body: withBlock }))
    expect(await revise({ bodyMarkdown: 'Text only.' })).toEqual({
      refused: 'changes',
      problem: textLeavesOut(['a picture']),
    })
    expect(textLeavesOut(['a picture'])).toContain('leaves out a picture from the current text')
    expect(posts.saveDraft).not.toHaveBeenCalled()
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
    expect(await revise({ bodyMarkdown: '- [picture: rink]' })).toEqual({
      refused: 'picture-line',
      problem: misplacedLine('rink', 'changed', true),
    })
    expect(posts.saveDraft).not.toHaveBeenCalled()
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
    posts = deskOf(liveItem({ body: placed }))
    readBody.mockResolvedValueOnce({
      ok: true,
      body: textOf('[picture: rink]', 'Skate rental is free.', '[picture: rink]'),
    })
    await revise({ bodyMarkdown: '[picture: rink]\n\nSkate rental is free.\n\n[picture: rink]' })
    const body = JSON.stringify((savedWith().changes as { body: unknown }).body)
    expect(body.match(/"blockName":"picture: rink"/g)).toHaveLength(1)
    expect(body).toContain('"id":"block-1"')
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
    posts = deskOf(liveItem({ body: twice }))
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
    posts = deskOf(liveItem({ body: linked }))
    await revise({ replaceLinks: [{ from: 'https://example.com/old', to: '/rentals' }] })
    expect(JSON.stringify(savedWith().changes)).toContain('"url":"/rentals"')
    posts = deskOf(liveItem({ body: linked }))
    expect(
      await revise({ replaceLinks: [{ from: 'https://example.com/none', to: '/rentals' }] }),
    ).toEqual({ refused: 'changes', problem: linksNotFound([0]) })
    expect(linksNotFound([0])).toContain('replaceLinks #1')
    expect(posts.saveDraft).not.toHaveBeenCalled()
  })
})
