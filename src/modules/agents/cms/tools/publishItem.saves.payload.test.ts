import { revalidatePath } from 'next/cache'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { NO_REVALIDATE, paragraph } from '@/platform/payload/testing/inMemoryPayload'

import { NOT_TAKEN_BACK } from '../../domain/publishOnRequest'
import {
  bootPublishOnRequest,
  type PublishOnRequestHarness,
} from '../../testing/publishOnRequestHarness'

// A published item refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/**
 * Publishing on the owner's word (#1659) when other saves land around the tool's own, over real
 * MCP requests to Payload on in-memory SQLite: a staff save right after a publish on request ends
 * the tool's right to take it back, and a step after saving that fails (refreshing the pages)
 * still answers a change that was saved, since the database keeps no transactions. Without the
 * item's version history, nothing is taken back.
 */

let h: PublishOnRequestHarness

beforeAll(async () => {
  h = await bootPublishOnRequest()
}, 60_000)

beforeEach(async () => {
  await h.setSwitch(false)
  vi.mocked(revalidatePath).mockClear()
})

const heldDraft: PublishOnRequestHarness['heldDraft'] = (extra) => h.heldDraft(extra)
const call: PublishOnRequestHarness['call'] = (...args) => h.call(...args)
const answerOf: PublishOnRequestHarness['answerOf'] = (name, args) => h.answerOf(name, args)

describe('a staff save right after a publish on request', () => {
  it('refuses an item staff published again right after this tool did', async () => {
    const item = await heldDraft()
    await answerOf('publishItem', item)
    await h.payload.update({
      collection: 'posts',
      id: item.id,
      data: { _status: 'published' },
      user: h.admin,
      overrideAccess: false,
      context: NO_REVALIDATE,
    })
    expect((await call('unpublishItem', item)).text).toContain(NOT_TAKEN_BACK)
    expect(await h.isPublished('posts', item.id)).toBe(true)
  })

  it('refuses an item staff started editing right after this tool published it', async () => {
    const item = await heldDraft()
    await answerOf('publishItem', item)
    // An unsaved edit in Admin is kept as an autosaved draft
    await h.payload.update({
      collection: 'posts',
      id: item.id,
      data: { content: paragraph('Staff are rewording this.') },
      draft: true,
      autosave: true,
      user: h.admin,
      overrideAccess: false,
      context: NO_REVALIDATE,
    })
    expect((await call('unpublishItem', item)).text).toContain(NOT_TAKEN_BACK)
    expect(await h.isPublished('posts', item.id)).toBe(true)
  })
})

describe('version history that cannot be read', () => {
  it('refuses to take an item back, since a later save could not be ruled out', async () => {
    const item = await heldDraft()
    await answerOf('publishItem', item)
    const spy = vi.spyOn(h.payload, 'findVersions').mockRejectedValueOnce(new Error('Read failed.'))
    try {
      expect((await call('unpublishItem', item)).text).toContain(NOT_TAKEN_BACK)
    } finally {
      spy.mockRestore()
    }
    expect(await h.isPublished('posts', item.id)).toBe(true)
  })
})

describe('a step after saving that fails', () => {
  const failOnce = () =>
    vi.mocked(revalidatePath).mockImplementationOnce(() => {
      throw new Error('The pages could not be refreshed.')
    })

  it('still answers a publish that was saved', async () => {
    const item = await heldDraft()
    failOnce()
    expect(await answerOf('publishItem', item)).toMatchObject({ status: 'published' })
    expect(await h.isPublished('posts', item.id)).toBe(true)
  })

  it('still answers a take-back that was saved', async () => {
    const item = await heldDraft()
    await answerOf('publishItem', item)
    failOnce()
    expect(await answerOf('unpublishItem', item)).toMatchObject({ status: 'unpublished' })
    expect(await h.isPublished('posts', item.id)).toBe(false)
  })
})
