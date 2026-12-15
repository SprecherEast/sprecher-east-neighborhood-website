import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const cache = vi.hoisted(() => ({ expireCacheTag: vi.fn() }))
vi.mock('@/platform/payload/expireCacheTag', () => cache)

import type { ContentChange, ContentKind } from '@/platform/lib'

import { rememberOldAddresses } from './rememberOldAddresses'

type Row = {
  id: number
  from: string
  to?: { type?: string; reference?: { relationTo: string; value: number }; url?: string | null }
}

/** The redirects collection in memory, answering the few calls the store makes. */
function payloadWith(start: Row[] = []) {
  let rows = [...start]
  let next = 100
  const payload = {
    find: vi.fn(async ({ where }: { where: { from: { equals: string } } }) => ({
      docs: rows.filter((row) => row.from === where.from.equals),
    })),
    create: vi.fn(
      async ({ data }: { data: Omit<Row, 'id'> }) => void rows.push({ id: next++, ...data }),
    ),
    update: vi.fn(
      async ({ id, data }: { id: number; data: Omit<Row, 'id'> }) =>
        void (rows = rows.map((row) => (row.id === id ? { id, ...data } : row))),
    ),
    delete: vi.fn(
      async ({ id }: { id: number }) => void (rows = rows.filter((row) => row.id !== id)),
    ),
  }
  const redirects = () =>
    rows.map(({ from, to }) => [from, to?.reference?.relationTo, to?.reference?.value])
  return { req: { payload } as unknown as PayloadRequest, payload, redirects }
}

const PAGE: ContentKind = { area: 'site', type: 'page' }
const POST: ContentKind = { area: 'news', type: 'post' }
const EVENT: ContentKind = { area: 'events', type: 'event' }
const listener = rememberOldAddresses({ pages: PAGE, posts: POST, events: EVENT })

const rename = (kind: ContentKind, from: string, to: string, itemId = '7'): ContentChange => ({
  ...kind,
  id: to,
  previousId: from,
  itemId,
})

describe('rememberOldAddresses', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sends the old address of a renamed post to the post itself', async () => {
    const { req, redirects } = payloadWith()

    await listener.announce(rename(POST, 'potluck', 'block-party'), req)

    expect(redirects()).toEqual([['/posts/potluck', 'posts', 7]])
  })

  it('remembers an event at its own address, and a page at the root', async () => {
    const { req, redirects } = payloadWith()

    await listener.announce(rename(EVENT, 'old-potluck', 'potluck', '3'), req)
    await listener.announce(rename(PAGE, 'about-us', 'about', '5'), req)

    expect(redirects()).toEqual([
      ['/events/old-potluck', 'events', 3],
      ['/about-us', 'pages', 5],
    ])
  })

  it('removes the redirect of an address the item returns to, in the same request', async () => {
    const { req, redirects, payload } = payloadWith([
      {
        id: 1,
        from: '/posts/one',
        to: { type: 'reference', reference: { relationTo: 'posts', value: 7 } },
      },
    ])

    await listener.announce(rename(POST, 'two', 'one'), req)

    expect(redirects()).toEqual([['/posts/two', 'posts', 7]])
    expect(payload.delete).toHaveBeenCalledWith(expect.objectContaining({ id: 1, req }))
    expect(cache.expireCacheTag.mock.calls).toEqual([['posts_7'], ['redirects']])
  })

  it('takes the address from another item’s redirect, and leaves a custom one at the earlier address', async () => {
    const { req, redirects, payload } = payloadWith([
      {
        id: 1,
        from: '/posts/one',
        to: { type: 'reference', reference: { relationTo: 'posts', value: 9 } },
      },
      { id: 2, from: '/posts/old', to: { type: 'custom', url: '/somewhere' } },
    ])

    await listener.announce(rename(POST, 'old', 'one'), req)

    expect(payload.create).not.toHaveBeenCalled()
    expect(redirects()).toEqual([['/posts/old', undefined, undefined]])
  })

  it('gives a first publish its address, away from the item that had it before', async () => {
    const { req, redirects } = payloadWith([
      {
        id: 1,
        from: '/posts/c',
        to: { type: 'reference', reference: { relationTo: 'posts', value: 3 } },
      },
    ])

    await listener.announce({ ...POST, id: 'c', itemId: '4' }, req)

    expect(redirects()).toEqual([])
    expect(cache.expireCacheTag.mock.calls).toEqual([['posts_4'], ['redirects']])
  })

  it.each([
    ['a slug that leaves the site', 'old', '/evil.com'],
    ['a backslash', 'old', '\\x'],
    ['a climb out of the path', 'old', '../x'],
    ['a protocol-relative address', 'old', '//x'],
    ['an earlier slug that was never safe', '/x', 'new'],
  ])('stores no redirect for %s', async (_case, from, to) => {
    const { req, payload } = payloadWith()

    await listener.announce(rename(PAGE, from, to), req)

    expect(payload.find).not.toHaveBeenCalled()
    expect(payload.create).not.toHaveBeenCalled()
  })

  it('does nothing for a save that kept its address, content it does not know, or no request', async () => {
    const { req, payload } = payloadWith()

    await listener.announce({ ...POST, id: 'potluck' }, req)
    await listener.announce(rename({ area: 'directory', type: 'faq' }, 'a', 'b'), req)
    await listener.announce(rename(POST, 'a', 'b'))
    await listener.announce({ ...POST, id: 'b', previousId: 'a' }, req)

    expect(payload.find).not.toHaveBeenCalled()
    expect(payload.create).not.toHaveBeenCalled()
  })

  it('lets a failed save through, as any step after the save does', async () => {
    const { req, payload } = payloadWith()
    payload.create.mockRejectedValueOnce(new Error('The redirect was not saved.'))

    await expect(listener.announce(rename(POST, 'a', 'b'), req)).rejects.toThrow('not saved')
  })
})
