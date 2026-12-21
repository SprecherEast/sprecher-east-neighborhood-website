import { describe, expect, it } from 'vitest'

import { joinItemAddresses } from './joinItemAddresses'

/** Each kind's lookup answers for its own ids only, so a wrong hand-off shows as the wrong address. */
const addresses = joinItemAddresses(
  { addressOf: async (id) => (id === '1' ? '/about' : null) },
  {
    post: async (id) => (id === '1' ? '/posts/park-cleanup' : null),
    event: async (id) => (id === '1' ? '/events/block-party' : null),
  },
)

describe('joinItemAddresses', () => {
  it('asks the owner of each kind of item for its address', async () => {
    expect(await addresses.addressOf({ type: 'page', id: '1' })).toBe('/about')
    expect(await addresses.addressOf({ type: 'post', id: '1' })).toBe('/posts/park-cleanup')
    expect(await addresses.addressOf({ type: 'event', id: '1' })).toBe('/events/block-party')
  })

  it('gives nothing for an item its owner has no address for', async () => {
    expect(await addresses.addressOf({ type: 'page', id: '2' })).toBeNull()
    expect(await addresses.addressOf({ type: 'post', id: '2' })).toBeNull()
    expect(await addresses.addressOf({ type: 'event', id: '2' })).toBeNull()
  })
})
