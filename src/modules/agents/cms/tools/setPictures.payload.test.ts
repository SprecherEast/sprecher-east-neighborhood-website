import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { NO_REVALIDATE, paragraph } from '@/platform/payload/testing/inMemoryPayload'

import { markersIn, markerText, NOT_A_HELD_DRAFT, placedOf } from '../../domain/pictures'
import {
  bootPublishOnRequest,
  type PublishOnRequestHarness,
} from '../../testing/publishOnRequestHarness'
import { PUBLISHER, SUGGESTER } from '../../testing/publishRuleHarness'

// A published item refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
// A small library of two pictures, in place of the real one
vi.mock('../../data/pictures/libraryDir', async () => {
  const path = await import('node:path')
  const dir = path.join(process.cwd(), 'src', 'modules', 'agents', 'testing', 'pictures')
  return { libraryDir: () => dir }
})

/**
 * Pictures on a held draft (#1671) over real MCP requests to Payload on in-memory SQLite: the
 * owner's Claude connection puts library pictures on a suggestion waiting for review, the first as
 * its cover and the others at the text's `[picture: name]` lines; a second call replaces the
 * first, an empty list takes them out; everything else is refused and nothing changes. An API key
 * never gets the tool.
 */

let h: PublishOnRequestHarness

beforeAll(async () => {
  h = await bootPublishOnRequest()
}, 60_000)

beforeEach(async () => {
  await h.setSwitch(false)
  await h.setClientScopes(['read', 'suggest', 'publish'])
})

const BODY = [
  'Pickup moves around the holidays.',
  '',
  markerText('inline-b'),
  '',
  'Check your address.',
]
const heldDraft = (extra: Record<string, unknown> = {}) =>
  h.heldDraft({ bodyMarkdown: BODY.join('\n'), ...extra })

type Doc = Record<string, unknown> & {
  content?: { root?: { children?: unknown[] } }
  meta?: Record<string, unknown>
}
const stored = async (id: number) => (await h.stored('posts', id)) as unknown as Doc
const mediaCount = async () =>
  (await h.payload.count({ collection: 'media', overrideAccess: true })).totalDocs
const mediaNamed = async (name: string) => {
  const { docs } = await h.payload.find({
    collection: 'media',
    where: { filename: { like: `library-${name}-` } },
    overrideAccess: true,
  })
  return docs
}
const placed = (doc: Doc) =>
  (doc.content?.root?.children ?? []).flatMap((node) => {
    const name = placedOf(node)
    return name ? [{ name, media: (node as { fields: { media: unknown } }).fields.media }] : []
  })

describe('setPictures', () => {
  it('sets the cover on the card and link preview, and a picture where the text marks it', async () => {
    const item = await heldDraft()
    const answer = await h.answerOf('setPictures', { ...item, pictures: ['cover-a', 'inline-b'] })
    expect(answer).toEqual({
      status: 'pictures-set',
      collection: 'posts',
      id: item.id,
      cover: 'cover-a',
      inText: ['inline-b'],
    })
    const [cover] = await mediaNamed('cover-a')
    const [inline] = await mediaNamed('inline-b')
    expect(cover).toMatchObject({ alt: 'A red test picture.', license: 'own' })
    expect(inline).toMatchObject({ credit: 'Jane Doe', license: 'cc-by' })
    const doc = await stored(item.id)
    expect(doc).toMatchObject({ _status: 'draft', moderationStatus: 'suggested' })
    expect(doc.heroImage).toBe(cover?.id)
    expect(doc.meta?.image).toBe(cover?.id)
    // The card text is kept
    expect(doc.meta?.description).toBe('Trash and recycling pickup moves one day later this week.')
    expect(placed(doc)).toEqual([{ name: 'inline-b', media: inline?.id }])
    expect(JSON.stringify(doc.content)).not.toContain(markerText('inline-b'))
    expect(JSON.stringify(doc.content)).toContain('Check your address.')
    const lines = String(doc.publishDecision).split('\n')
    expect(lines.at(-1)).toMatch(
      new RegExp(
        `^Pictures set on request .*agent account ${h.agent.id},.*: cover cover-a; in the text: inline-b\\.$`,
      ),
    )
  })

  it('gives the same result when run twice, reusing the media it made', async () => {
    const item = await heldDraft()
    const args = { ...item, pictures: ['cover-a', 'inline-b'] }
    await h.answerOf('setPictures', args)
    const count = await mediaCount()
    const first = await stored(item.id)
    await h.answerOf('setPictures', args)
    const second = await stored(item.id)
    expect(await mediaCount()).toBe(count)
    expect(second.heroImage).toBe(first.heroImage)
    expect(placed(second)).toEqual(placed(first))
    expect(second.content?.root?.children).toHaveLength(first.content?.root?.children?.length ?? 0)
  })

  it('takes every picture back out with an empty list: the marker and the category image return', async () => {
    const pixel = readFileSync(
      join(process.cwd(), 'src/modules/agents/testing/pictures/cover-a.png'),
    )
    const fallback = await h.payload.create({
      collection: 'media',
      data: { alt: 'The category picture.', license: 'own' },
      file: { data: pixel, mimetype: 'image/png', name: 'category.png', size: pixel.length },
      overrideAccess: true,
    })
    await h.payload.update({
      collection: 'categories',
      where: { slug: { equals: 'trash-recycling' } },
      data: { defaultImage: fallback.id },
      overrideAccess: true,
    })
    try {
      const item = await heldDraft()
      // A cover the text also marks shows in both places
      await h.answerOf('setPictures', { ...item, pictures: ['inline-b'] })
      const set = await stored(item.id)
      expect(placed(set)).toEqual([{ name: 'inline-b', media: set.heroImage }])
      const undone = await h.answerOf('setPictures', { ...item, pictures: [] })
      expect(undone).toMatchObject({ status: 'pictures-set', cover: null, inText: [] })
      const doc = await stored(item.id)
      expect(placed(doc)).toEqual([])
      expect(markersIn(doc.content)).toEqual(['inline-b'])
      expect(doc.heroImage).toBe(fallback.id)
      expect(doc.meta?.image).toBe(fallback.id)
      expect(String(doc.publishDecision).split('\n').at(-1)).toMatch(
        /^Pictures taken out on request/,
      )
    } finally {
      await h.payload.update({
        collection: 'categories',
        where: { slug: { equals: 'trash-recycling' } },
        data: { defaultImage: null },
        overrideAccess: true,
      })
    }
  })

  it('leaves the item publishable, and publishItem then shows the pictures live', async () => {
    const item = await heldDraft()
    await h.answerOf('setPictures', { ...item, pictures: ['cover-a', 'inline-b'] })
    expect(await h.answerOf('publishItem', item)).toMatchObject({ status: 'published' })
    const live = await h.payload.findByID({
      collection: 'posts',
      id: item.id,
      depth: 0,
      overrideAccess: true,
    })
    const [cover] = await mediaNamed('cover-a')
    expect(live.heroImage).toBe(cover?.id)
    expect(placed(live as unknown as Doc)).toHaveLength(1)
    // A live item is no longer this tool's to change
    const refused = await h.call('setPictures', { ...item, pictures: [] })
    expect(refused.text).toContain(NOT_A_HELD_DRAFT)
  })

  it.each([
    [['missing'], 'no picture named "missing"'],
    [['cover-a', 'cover-a'], '"cover-a" is listed twice'],
    [['inline-b', 'cover-a'], 'no [picture: cover-a] line'],
    [['cover-a'], 'a [picture: inline-b] line, but "inline-b" is not in the list'],
    [['../library'], 'Invalid'],
  ])('refuses %j and changes nothing', async (pictures, message) => {
    const item = await heldDraft()
    const before = await stored(item.id)
    const result = await h.call('setPictures', { ...item, pictures })
    expect(result.isError).toBe(true)
    expect(result.text).toContain(message)
    const after = await stored(item.id)
    expect(after.heroImage).toBe(before.heroImage)
    expect(after.content).toEqual(before.content)
    expect(after.publishDecision).toBe(before.publishDecision)
  })

  it('refuses a wrong title and staff content with one answer', async () => {
    const item = await heldDraft()
    const wrong = await h.call('setPictures', { ...item, title: 'Another', pictures: ['cover-a'] })
    expect(wrong.text).toContain(NOT_A_HELD_DRAFT)
    const staff = await h.payload.create({
      collection: 'posts',
      data: { title: 'Staff draft', content: paragraph('Text.') },
      draft: true,
      user: h.admin,
      overrideAccess: false,
      context: NO_REVALIDATE,
    })
    const result = await h.call('setPictures', {
      collection: 'posts',
      id: staff.id,
      title: 'Staff draft',
      pictures: ['cover-a'],
    })
    expect(result.text).toContain(NOT_A_HELD_DRAFT)
    expect((await stored(staff.id)).heroImage ?? null).toBeNull()
  })

  it('puts the cover on an event’s card and link preview too, and takes it back out', async () => {
    const item = await h.heldDraft({
      collection: 'events',
      startsAt: '2026-12-26T07:00:00-06:00',
      endsAt: null,
      allDay: true,
    })
    await h.answerOf('setPictures', { ...item, pictures: ['cover-a'] })
    const [cover] = await mediaNamed('cover-a')
    const doc = (await h.stored('events', item.id)) as unknown as Doc
    expect(doc.heroImage).toBe(cover?.id)
    expect(doc.meta?.image).toBe(cover?.id)
    await h.answerOf('setPictures', { ...item, pictures: [] })
    const undone = (await h.stored('events', item.id)) as unknown as Doc
    expect(undone.heroImage ?? null).toBe(undone.meta?.image ?? null)
    expect(undone.heroImage).not.toBe(cover?.id)
  })

  it.each([
    ['an API key with the publish scope', PUBLISHER],
    ['an API key without it', SUGGESTER],
  ])('is neither offered nor run for %s', async (_, key) => {
    const item = await heldDraft()
    expect((await h.mcp.tools(key)).tools).not.toContain('setPictures')
    const refused = await h.mcp.call(
      'tools/call',
      { name: 'setPictures', arguments: { ...item, pictures: ['cover-a'] } },
      key,
    )
    expect(refused.status).toBe(403)
    expect((await stored(item.id)).heroImage ?? null).toBeNull()
  })

  it('stops once the publish scope is taken away', async () => {
    const item = await heldDraft()
    expect((await h.mcp.tools(h.owner)).tools).toContain('setPictures')
    await h.setClientScopes(['read', 'suggest'])
    const refused = await h.mcp.call(
      'tools/call',
      { name: 'setPictures', arguments: { ...item, pictures: ['cover-a'] } },
      h.owner,
    )
    expect(refused.status).toBe(403)
  })
})
