import { revalidatePath } from 'next/cache'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { NO_REVALIDATE, paragraph } from '@/platform/payload/testing/inMemoryPayload'

import { NOT_TAKEN_BACK, NOT_YET_REFRESHED } from '../../domain/publishOnRequest'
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
 * still answers a change that was saved, since the database keeps no transactions; and a version
 * history that can't be read refuses the take-back, since a staff save since can't be ruled out.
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
    expect(await answerOf('unpublishItem', item)).toMatchObject({
      status: 'unpublished',
      note: NOT_YET_REFRESHED,
    })
    expect(await h.isPublished('posts', item.id)).toBe(false)
  })
})

describe('a version history that cannot be read', () => {
  type FindVersions = typeof h.payload.findVersions
  // Each one leaves the version before the latest unknown
  const unreadable: [string, (read: FindVersions) => FindVersions][] = [
    ['the read fails', () => () => Promise.reject(new Error('The versions could not be read.'))],
    [
      'it holds only the latest version',
      (read) => async (args) => {
        const found = await read(args)
        return { ...found, docs: found.docs.slice(0, 1) }
      },
    ],
  ]

  it.each(unreadable)(
    'refuses the take-back when %s, and leaves the item live',
    async (_, fake) => {
      const item = await heldDraft()
      await answerOf('publishItem', item)
      const read = h.payload.findVersions.bind(h.payload) as FindVersions
      const findVersions = vi
        .spyOn(h.payload, 'findVersions')
        .mockImplementationOnce(fake(read) as FindVersions)
      try {
        expect((await call('unpublishItem', item)).text).toContain(NOT_TAKEN_BACK)
        expect(findVersions).toHaveBeenCalled()
      } finally {
        findVersions.mockRestore()
      }
      expect(await h.isPublished('posts', item.id)).toBe(true)
    },
  )
})
