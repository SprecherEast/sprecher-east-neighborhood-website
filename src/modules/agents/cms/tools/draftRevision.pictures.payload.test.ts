import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  markerLinesIn,
  misplacedLine,
  PICTURE_LINES_LEFT,
  placedMediaIn,
} from '../../domain/pictures'
import {
  bootPublishOnRequest,
  type PublishOnRequestHarness,
} from '../../testing/publishOnRequestHarness'
import { revisionFixtures } from '../../testing/revisionFixtures'

// A save refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
// A small library of two pictures, in place of the real one
vi.mock('../../data/pictures/libraryDir', async () => {
  const path = await import('node:path')
  const dir = path.join(process.cwd(), 'src', 'modules', 'agents', 'testing', 'pictures')
  return { libraryDir: () => dir }
})

/**
 * Pictures and revisions (#1488): a revision keeps the library pictures the live text shows, with
 * the media they had, and nothing goes live with a `[picture: name]` line still in its text. An
 * empty picture list on a revision gives it back the live cover and link-preview picture.
 */

let h: PublishOnRequestHarness

beforeAll(async () => {
  h = await bootPublishOnRequest()
})

beforeEach(async () => {
  await h.setSwitch(false)
  await h.setClientScopes(['read', 'suggest', 'publish'])
})

const { liveItem, live, latest } = revisionFixtures(() => h)

const BODY = ['Pickup moves around the holidays.', '', '[picture: inline-b]', '', 'Check.'].join(
  '\n',
)

/** A suggestion published with its pictures in place, as the owner's connection does it. */
async function livePostWithPictures() {
  const item = await h.heldDraft({ bodyMarkdown: BODY })
  await h.answerOf('setPictures', { ...item, pictures: ['cover-a', 'inline-b'] })
  await h.answerOf('publishItem', item)
  return { ...item, collection: 'posts' as const }
}

describe('a revision keeps the library pictures of the live text', () => {
  it('puts a picture whose line the new text keeps back with the same media', async () => {
    const item = await livePostWithPictures()
    const before = placedMediaIn((await live('posts', item.id)).content)
    await h.answerOf('draftRevision', {
      ...item,
      changes: { bodyMarkdown: BODY.replace('Pickup moves', 'Pickup now moves') },
    })
    const draft = (await latest('posts', item.id)).content
    expect(placedMediaIn(draft)).toEqual(before)
    expect(markerLinesIn(draft)).toEqual([])
    await h.answerOf('publishItem', item)
    const after = (await live('posts', item.id)).content
    expect(placedMediaIn(after)).toEqual(before)
    expect(JSON.stringify(after)).toContain('Pickup now moves')
    expect(JSON.stringify(after)).not.toContain('[picture: inline-b]')
  })
})

describe('nothing goes live with a picture line still in its text', () => {
  it('refuses a held suggestion whose picture was never set', async () => {
    const item = await h.heldDraft({ bodyMarkdown: BODY })
    const result = await h.call('publishItem', item)
    expect(result.isError).toBe(true)
    expect(result.text).toContain(PICTURE_LINES_LEFT)
    expect(await h.isPublished('posts', item.id)).toBe(false)
  })

  it('refuses a revision with a new picture line until setPictures fills it', async () => {
    const item = await liveItem('posts')
    await h.answerOf('draftRevision', {
      ...item,
      changes: { bodyMarkdown: 'New prices.\n\n[picture: inline-b]' },
    })
    expect((await h.call('publishItem', item)).text).toContain(PICTURE_LINES_LEFT)
    expect(JSON.stringify((await live('posts', item.id)).content)).not.toContain('New prices')
    await h.answerOf('setPictures', { ...item, pictures: ['cover-a', 'inline-b'] })
    // The pictures are pending too, so a later call is told of them (#2208)
    const later = await h.call('draftRevision', { ...item, changes: { summary: 'New.' } })
    expect(later.text).toMatch(/differs from the live version in: .*heroImage/)
    expect(await h.answerOf('publishItem', item)).toMatchObject({ status: 'published' })
  })

  it('refuses a revision whose pictures were taken back out', async () => {
    const item = await livePostWithPictures()
    await h.answerOf('draftRevision', { ...item, changes: { summary: 'New prices.' } })
    await h.answerOf('setPictures', { ...item, pictures: [] })
    expect((await h.call('publishItem', item)).text).toContain(PICTURE_LINES_LEFT)
    expect(await h.isPublished('posts', item.id)).toBe(true)
  })
})

describe('a picture line that shares its paragraph is refused, as the reader reads it (#1848)', () => {
  // A hard break (two spaces, or Shift+Enter in Admin), a line Markdown merges into its
  // paragraph for want of blank lines, and a checklist item
  const SHARED = [
    'Intro  \n[picture: inline-b]',
    'Intro\n[picture: inline-b]\nAfter',
    '- [ ] [picture: inline-b]',
  ]

  it.each(SHARED)('draftRevision refuses %j and saves nothing', async (bodyMarkdown) => {
    const item = await liveItem('posts')
    const result = await h.call('draftRevision', { ...item, changes: { bodyMarkdown } })
    expect(result.isError).toBe(true)
    expect(result.text).toContain(misplacedLine('inline-b', 'changed', true))
    expect((await latest('posts', item.id))._status).toBe('published')
  })

  it.each(SHARED)('setPictures and publishItem refuse a suggestion of %j', async (bodyMarkdown) => {
    const item = await h.heldDraft({ bodyMarkdown })
    const pictures = await h.call('setPictures', { ...item, pictures: ['cover-a', 'inline-b'] })
    expect(pictures.text).toContain(misplacedLine('inline-b', 'changed', false))
    const publish = await h.call('publishItem', item)
    expect(publish.text).toContain(misplacedLine('inline-b', 'published', false))
    expect(await h.isPublished('posts', item.id)).toBe(false)
  })
})

describe('setPictures with an empty list on a revision', () => {
  it('gives back the live cover and the live link-preview picture, each its own', async () => {
    const pixel = readFileSync(
      join(process.cwd(), 'src/modules/agents/testing/pictures/cover-a.png'),
    )
    const upload = (name: string) =>
      h.payload.create({
        collection: 'media',
        data: { alt: `The ${name} picture.`, license: 'own' },
        file: { data: pixel, mimetype: 'image/png', name: `${name}.png`, size: pixel.length },
        overrideAccess: true,
      })
    const [hero, preview] = [await upload('hero'), await upload('preview')]
    const item = await liveItem('posts', {
      heroImage: hero.id,
      meta: { description: 'Skating at Door Creek.', image: preview.id },
    })
    await h.answerOf('draftRevision', { ...item, changes: { summary: 'New prices.' } })
    await h.answerOf('setPictures', { ...item, pictures: ['cover-a'] })
    await h.answerOf('setPictures', { ...item, pictures: [] })
    const draft = await latest('posts', item.id)
    expect(draft.heroImage).toBe(hero.id)
    expect((draft.meta as Record<string, unknown>).image).toBe(preview.id)
  })
})
