import type { Payload } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { findVisibleSlug } from './visibleSlug'

/** A Payload whose `findByID` gives `item`, so the test sees how it was asked. */
const payloadGiving = (item: { slug?: string | null } | null) => {
  const findByID = vi.fn(async () => item)
  return { payload: { findByID } as unknown as Payload, findByID }
}

describe('findVisibleSlug', () => {
  it('reads the item once as a visitor, by its stored id, and gives its slug', async () => {
    const { payload, findByID } = payloadGiving({ slug: 'park-cleanup' })

    expect(await findVisibleSlug(payload, 'posts', '7')).toBe('park-cleanup')
    expect(findByID).toHaveBeenCalledWith({
      collection: 'posts',
      id: 7,
      depth: 0,
      overrideAccess: false,
      disableErrors: true,
      select: { slug: true },
    })
  })

  it('gives nothing when a visitor may not read the item', async () => {
    expect(await findVisibleSlug(payloadGiving(null).payload, 'events', '7')).toBeNull()
  })

  it.each(['not-an-id', '', '-1', '1.5', '0'])(
    'asks nothing for the id %j, which names no item',
    async (id) => {
      const { payload, findByID } = payloadGiving({ slug: 'x' })

      expect(await findVisibleSlug(payload, 'pages', id)).toBeNull()
      expect(findByID).not.toHaveBeenCalled()
    },
  )
})
