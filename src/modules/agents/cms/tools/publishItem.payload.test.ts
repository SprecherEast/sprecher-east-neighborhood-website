import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { NO_REVALIDATE, paragraph } from '@/platform/payload/testing/inMemoryPayload'

import { NOT_PUBLISHABLE, NOT_TAKEN_BACK, ON_REQUEST_PREFIX } from '../../domain/publishOnRequest'
import {
  bootPublishRule,
  PUBLISHER,
  type PublishRuleHarness,
  SUGGESTER,
} from '../../testing/publishRuleHarness'

// A published item refreshes the site's pages, which needs Next.js; here it is a no-op
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/**
 * Publishing on the owner's word (#1659) over real MCP requests to Payload on in-memory SQLite:
 * a client with the publish scope publishes a held suggestion named by id and exact title, and
 * can take back only what it published; every other item, title or credential is refused with
 * one answer and nothing changes. The publish rule's switch stays off throughout, as on the site.
 */

let h: PublishRuleHarness

beforeAll(async () => {
  h = await bootPublishRule()
}, 60_000)

beforeEach(async () => {
  await h.setSwitch(false)
  await h.setScopes(['read', 'suggest', 'publish'])
})

/** A suggestion held as a draft, as the agent stores it. */
async function heldDraft(extra: Record<string, unknown> = {}) {
  const args = h.item(extra)
  const answer = await h.answerOf(args)
  expect(answer).toMatchObject({ status: 'created', published: false })
  return { id: answer.id, title: String(args.title), collection: String(args.collection) }
}

const call = (
  name: 'publishItem' | 'unpublishItem',
  args: Record<string, unknown>,
  key = PUBLISHER,
) => h.mcp.tool(name, args, key)

const answerOf = async (name: 'publishItem' | 'unpublishItem', args: Record<string, unknown>) => {
  const result = await call(name, args)
  if (result.isError) throw new Error(`The call failed: ${result.text}`)
  return JSON.parse(result.text) as Record<string, unknown>
}

describe('publishItem', () => {
  it('publishes the named held draft and answers its live link', async () => {
    const item = await heldDraft()
    const answer = await answerOf('publishItem', item)
    expect(answer).toMatchObject({ status: 'published', collection: 'posts', id: item.id })
    expect(String(answer.url)).toMatch(/\/posts\/holiday-trash-pickup-moves-a-day-/)
    const doc = await h.stored('posts', item.id)
    expect(doc).toMatchObject({ _status: 'published', moderationStatus: 'approved' })
    expect(doc.publishDecision).toMatch(new RegExp(`^${ON_REQUEST_PREFIX}`))
    expect(await h.isPublished('posts', item.id)).toBe(true)
  })

  it('publishes an event too', async () => {
    const item = await heldDraft({
      collection: 'events',
      startsAt: '2026-12-26T07:00:00-06:00',
      endsAt: null,
      allDay: true,
    })
    expect(await answerOf('publishItem', item)).toMatchObject({ status: 'published' })
    expect(await h.isPublished('events', item.id)).toBe(true)
  })

  it('publishes the latest draft, as staff last saved it', async () => {
    const item = await heldDraft()
    const title = `${item.title} (edited)`
    await h.payload.update({
      collection: 'posts',
      id: item.id,
      data: { title },
      draft: true,
      user: h.admin,
      overrideAccess: false,
      context: NO_REVALIDATE,
    })
    expect((await call('publishItem', item)).text).toContain(NOT_PUBLISHABLE)
    await answerOf('publishItem', { ...item, title })
    const live = await h.payload.findByID({
      collection: 'posts',
      id: item.id,
      overrideAccess: false,
    })
    expect(live.title).toBe(title)
  })

  it.each([
    [
      'a title that is not exactly the item’s',
      (i: { title: string }) => ({ title: `${i.title}!` }),
    ],
    ['an id that does not exist', () => ({ id: 999_999 })],
    ['the other collection', () => ({ collection: 'events' })],
  ])('refuses %s with one answer, changing nothing', async (_, change) => {
    const item = await heldDraft()
    const result = await call('publishItem', { ...item, ...change(item) })
    expect(result.isError).toBe(true)
    expect(result.text).toContain(NOT_PUBLISHABLE)
    expect(await h.isPublished('posts', item.id)).toBe(false)
  })

  it('refuses an item that is already live', async () => {
    const item = await heldDraft()
    await answerOf('publishItem', item)
    expect((await call('publishItem', item)).text).toContain(NOT_PUBLISHABLE)
  })

  it('refuses staff content, which is not a suggestion', async () => {
    const staff = await h.payload.create({
      collection: 'posts',
      data: { title: 'Staff draft', content: paragraph('Text.') },
      draft: true,
      user: h.admin,
      overrideAccess: false,
      context: NO_REVALIDATE,
    })
    const result = await call('publishItem', {
      collection: 'posts',
      id: staff.id,
      title: 'Staff draft',
    })
    expect(result.text).toContain(NOT_PUBLISHABLE)
    expect(await h.isPublished('posts', staff.id)).toBe(false)
  })

  it('is neither offered nor run for a credential without the publish scope', async () => {
    const item = await heldDraft()
    expect((await h.mcp.tools(SUGGESTER)).tools).not.toContain('publishItem')
    const refused = await h.mcp.call(
      'tools/call',
      { name: 'publishItem', arguments: item },
      SUGGESTER,
    )
    expect(refused.status).toBe(403)
    expect(refused.headers.get('WWW-Authenticate')).toContain('scope="publish"')
    expect(await h.isPublished('posts', item.id)).toBe(false)
  })

  it('stops on the next call once the scope is taken away', async () => {
    const item = await heldDraft()
    await h.setScopes(['read', 'suggest'])
    const refused = await h.mcp.call(
      'tools/call',
      { name: 'publishItem', arguments: item },
      PUBLISHER,
    )
    expect(refused.status).toBe(403)
    expect(await h.isPublished('posts', item.id)).toBe(false)
  })

  it('leaves an agent’s own update refused, so this tool stays the only way', async () => {
    const item = await heldDraft()
    await expect(
      h.payload.update({
        collection: 'posts',
        id: item.id,
        data: { _status: 'published' },
        user: h.agent,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
    expect(await h.isPublished('posts', item.id)).toBe(false)
  })
})

describe('unpublishItem', () => {
  it('takes an item it published back to the review queue, and it can be published again', async () => {
    const item = await heldDraft()
    await answerOf('publishItem', item)
    expect(await answerOf('unpublishItem', item)).toMatchObject({ status: 'unpublished' })
    expect(await h.isPublished('posts', item.id)).toBe(false)
    expect(await h.stored('posts', item.id)).toMatchObject({
      _status: 'draft',
      moderationStatus: 'suggested',
    })
    await answerOf('publishItem', item)
    expect(await h.isPublished('posts', item.id)).toBe(true)
  })

  it('refuses an item staff published', async () => {
    const asStaff = { user: h.admin, overrideAccess: false, context: NO_REVALIDATE } as const
    const staff = await h.payload.create({
      collection: 'posts',
      data: { title: 'Staff post', content: paragraph('Text.') },
      draft: true,
      ...asStaff,
    })
    await h.payload.update({
      collection: 'posts',
      id: staff.id,
      data: { _status: 'published' },
      ...asStaff,
    })
    const result = await call('unpublishItem', {
      collection: 'posts',
      id: staff.id,
      title: 'Staff post',
    })
    expect(result.text).toContain(NOT_TAKEN_BACK)
    expect(await h.isPublished('posts', staff.id)).toBe(true)
  })

  it('refuses a held draft and a wrong title', async () => {
    const item = await heldDraft()
    expect((await call('unpublishItem', item)).text).toContain(NOT_TAKEN_BACK)
    await answerOf('publishItem', item)
    expect((await call('unpublishItem', { ...item, title: 'Other' })).text).toContain(
      NOT_TAKEN_BACK,
    )
    expect(await h.isPublished('posts', item.id)).toBe(true)
  })
})
