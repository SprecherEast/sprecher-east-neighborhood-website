import { describe, expect, it, vi } from 'vitest'

import { fakeConfirmation, inMemoryConfirmationStore } from '../testing/inMemoryConfirmationStore'
import { isAddressConfirmed } from './isAddressConfirmed'

const store = inMemoryConfirmationStore([
  {
    token: 'a'.repeat(43),
    confirmation: fakeConfirmation({
      id: '1',
      email: 'ana@example.com',
      confirmedAt: '2026-10-21T00:00:00.000Z',
    }),
  },
  { token: 'b'.repeat(43), confirmation: fakeConfirmation({ id: '2', email: 'ben@example.com' }) },
])

describe('isAddressConfirmed', () => {
  it('is true only for an address whose link was clicked, in any letter case', async () => {
    expect(await isAddressConfirmed(store, ' Ana@Example.com ')).toBe(true)
    expect(await isAddressConfirmed(store, 'ben@example.com')).toBe(false)
    expect(await isAddressConfirmed(store, 'cy@example.com')).toBe(false)
  })

  it('is false, reading nothing, for anything that is not one address', async () => {
    const findByAddress = vi.fn()
    for (const value of ['not an address', 'ana@example.com, ben@example.com', '', 42, null]) {
      expect(await isAddressConfirmed({ findByAddress }, value)).toBe(false)
    }
    expect(findByAddress).not.toHaveBeenCalled()
  })
})
