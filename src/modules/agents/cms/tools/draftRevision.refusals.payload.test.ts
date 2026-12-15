import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { NO_REVALIDATE, paragraph } from '@/platform/payload/testing/inMemoryPayload'

import { NOT_REVISABLE } from '../../domain/revision'
import {
  bootPublishOnRequest,
  type PublishOnRequestHarness,
} from '../../testing/publishOnRequestHarness'
import { PUBLISHER, SUGGESTER } from '../../testing/publishRuleHarness'
import { revisionFixtures } from '../../testing/revisionFixtures'

// A save refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/**
 * What `draftRevision` (#1488) refuses, over real MCP requests to Payload on in-memory SQLite:
 * publishing, deleting, a bulk change, another collection, a field it does not change, a text that
 * drops a block, an API key and a wrong title. Each leaves the live item as it was.
 */

let h: PublishOnRequestHarness

beforeAll(async () => {
  h = await bootPublishOnRequest()
}, 60_000)

beforeEach(async () => {
  await h.setSwitch(false)
  await h.setClientScopes(['read', 'suggest', 'publish'])
})

const { liveItem, live, latest, revise } = revisionFixtures(() => h)
const asStaff = () => ({ user: h.admin, overrideAccess: false, context: NO_REVALIDATE }) as const

describe('what draftRevision refuses, changing nothing', () => {
  it.each([
    [
      'a title that is not exactly the live one',
      (i: { title: string }) => ({ title: `${i.title}!` }),
    ],
    ['an id that does not exist', () => ({ id: 999_999 })],
    ['the other collection', () => ({ collection: 'posts' })],
  ])('%s, with one answer', async (_, change) => {
    const item = await liveItem('events')
    const result = await h.call('draftRevision', {
      ...item,
      ...change(item),
      changes: { summary: 'Other.' },
    })
    expect(result.isError).toBe(true)
    expect(result.text).toContain(NOT_REVISABLE)
    expect(await latest('events', item.id)).toMatchObject({ _status: 'published' })
  })

  it('refuses a held suggestion, which has nothing live', async () => {
    const held = await h.heldDraft()
    const result = await revise(held, { summary: 'Other.' })
    expect(result.text).toContain(NOT_REVISABLE)
    expect(await h.isPublished('posts', held.id)).toBe(false)
  })

  it('refuses an item a staff draft is pending on', async () => {
    const item = await liveItem('posts')
    await h.payload.update({
      collection: 'posts',
      id: item.id,
      data: { title: `${item.title} (staff edit)` },
      draft: true,
      ...asStaff(),
    })
    expect((await revise(item, { summary: 'Other.' })).text).toContain(NOT_REVISABLE)
    expect((await latest('posts', item.id)).title).toBe(`${item.title} (staff edit)`)
  })

  it.each([
    ['publishing inside the changes', { changes: { summary: 'x', _status: 'published' } }],
    ['a field it does not change', { changes: { moderationStatus: 'approved' } }],
    ['no change at all', { changes: {} }],
    ['an event’s link on a post', { collection: 'posts', changes: { registrationUrl: null } }],
    ['a link that is not a web address', { changes: { registrationUrl: 'javascript:alert(1)' } }],
    ['an end without a start', { changes: { endsAt: '2027-01-08T20:00:00-06:00' } }],
    [
      'a bulk change',
      { id: undefined, where: { id: { exists: true } }, changes: { summary: 'x' } },
    ],
  ])('refuses %s before anything is read', async (_, args) => {
    const item = await liveItem('events')
    const result = await h.call('draftRevision', { ...item, ...args })
    expect(result.isError).toBe(true)
    expect(await latest('events', item.id)).toMatchObject({ _status: 'published' })
  })

  it('ignores a publish asked for beside the changes: an argument it does not define never reaches it', async () => {
    const item = await liveItem('events')
    await h.answerOf('draftRevision', { ...item, changes: { summary: 'x' }, _status: 'published' })
    expect((await live('events', item.id)).description).toBe('A talk about the data center plan.')
    expect(await latest('events', item.id)).toMatchObject({ _status: 'draft', description: 'x' })
  })

  it.each(['users', 'form-submissions', 'pages', 'categories', 'media'])(
    'refuses the %s collection',
    async (collection) => {
      const result = await h.call('draftRevision', {
        collection,
        id: 1,
        title: 'Anything',
        changes: { title: 'Changed' },
      })
      expect(result.isError).toBe(true)
    },
  )

  it('refuses a new text that leaves out a block the live text holds', async () => {
    const block = {
      type: 'block',
      version: 2,
      format: '',
      fields: { id: 'c1', blockName: '', blockType: 'code', language: 'typescript', code: 'x' },
    }
    const content = paragraph('Prices.')
    content.root.children.push(block as never)
    const item = await liveItem('posts', { content })
    const result = await revise(item, { bodyMarkdown: 'Only words now.' })
    expect(result.isError).toBe(true)
    expect(result.text).toContain('leaves out a code')
    expect(await latest('posts', item.id)).toMatchObject({ _status: 'published' })
  })
})

describe('who has draftRevision', () => {
  it.each([
    ['an API key with the publish scope', PUBLISHER],
    ['an API key without it', SUGGESTER],
  ])('is neither offered nor run for %s', async (_, key) => {
    const item = await liveItem('events')
    expect((await h.mcp.tools(key)).tools).not.toContain('draftRevision')
    const refused = await h.mcp.call(
      'tools/call',
      { name: 'draftRevision', arguments: { ...item, changes: { title: 'Changed' } } },
      key,
    )
    expect(refused.status).toBe(403)
    expect(await latest('events', item.id)).toMatchObject({ _status: 'published' })
  })

  it('stops on the next call once the publish scope is taken away', async () => {
    const item = await liveItem('events')
    expect((await h.mcp.tools(h.owner)).tools).toContain('draftRevision')
    await h.setClientScopes(['read', 'suggest'])
    const refused = await h.mcp.call(
      'tools/call',
      { name: 'draftRevision', arguments: { ...item, changes: { title: 'Changed' } } },
      h.owner,
    )
    expect(refused.status).toBe(403)
    expect(refused.headers.get('WWW-Authenticate')).toContain('scope="publish"')
  })

  it('offers the owner’s connection no raw update or delete of content', async () => {
    const { tools } = await h.mcp.tools(h.owner)
    for (const name of ['updatePosts', 'updateEvents', 'deletePosts', 'deleteEvents']) {
      expect(tools).not.toContain(name)
    }
    const item = await liveItem('posts')
    const result = await h.call('deletePosts' as never, { id: item.id })
    expect(result.isError).toBe(true)
    expect(await h.isPublished('posts', item.id)).toBe(true)
  })
})
